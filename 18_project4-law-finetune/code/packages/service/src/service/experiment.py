"""Langfuse Experiments 실행 (담당: 서비스).   uv run python -m service.experiment [--send]

Colab 에서 만든 dev_outputs.json (문항별 질문·지문·정답 + 버전별 답변)을 읽어, 버전(base·sft-v1 …)마다 실험을 한 번씩 돌린다.
Langfuse 의 Experiments 화면에서 버전을 골라 비교하면 지표별 평균과 문항별 차이를 볼 수 있다.

약속
- 기본은 드라이런: 같은 코드로 점수를 계산해 터미널에 보여 줄 뿐, Langfuse 로는 아무것도 보내지 않는다. 올리려면 --send
- 입력(input)은 버전이 달라도 같다. Langfuse 는 입력의 해시로 문항을 짝지어 비교한다. 버전마다 다른 값은 metadata 에 둔다
- 실패한 문항·답이 없는 문항도 결과에서 빼지 않는다: 점수 0 으로 분모에 넣는다 ("없는 문항은 통과가 아니다")
- 정답(expected_output)은 채점에만 쓴다. 모델 입력에는 답을 만들 때부터 들어가지 않았다
- 점수는 코드로 계산하는 결정적 지표만 쓴다 (LLM 판정은 아직 없다). 계산을 바꾸면 EVALUATOR_VERSION 을 올린다
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path

from langfuse import Evaluation, Langfuse, get_client

from common.errors import DataValidationError
from common.io import artifacts_dir

EVALUATOR_VERSION = "v1"  # 실험 metadata 에 남는다: 어떤 버전의 지표로 채점했는지 알 수 있게
DEFAULT_EXPERIMENT = "law-dev-gold"  # 법률 개발 문항 + 정답 지문 제공 (검색 없이 생성 효과만 비교)
_NUMBER = re.compile(r"\d+(?:[.,]\d+)*")


# ---------- 파일 읽기 ----------

def load_outputs(path: Path) -> dict:
    """Colab 9번 셀이 만든 파일을 읽고, 실험에 필요한 모양인지 확인한다 (틀리면 이유와 함께 멈춘다)."""
    path = Path(path)
    doc = json.loads(path.read_text(encoding="utf-8"))  # 없으면 FileNotFoundError, 깨졌으면 JSONDecodeError 가 그대로 올라간다
    items = doc.get("items") if isinstance(doc, dict) else None
    if not items:
        raise DataValidationError(f"{path}: items 가 비어 있습니다 (Colab 9번 셀을 끝까지 돌렸는지 확인)")
    seen: set[str] = set()
    for it in items:
        bad = [k for k in ("qid", "question", "expected_output") if not isinstance(it.get(k), str) or not it[k].strip()]
        if bad or not isinstance(it.get("outputs"), dict):
            raise DataValidationError(f"{path}: 문항 {it.get('qid')!r} 의 필수 항목이 비었거나 틀립니다: {bad or ['outputs']}")
        if it["qid"] in seen:
            raise DataValidationError(f"{path}: qid {it['qid']!r} 가 두 번 나옵니다")
        seen.add(it["qid"])
        for run, out in it["outputs"].items():
            if out.get("status") not in ("ok", "error") or (out["status"] == "ok" and not isinstance(out.get("answer"), str)):
                raise DataValidationError(f"{path}: {it['qid']} / {run} 의 status·answer 가 틀립니다: {str(out)[:80]}")
    return doc


def run_names(doc: dict) -> list[str]:
    """파일에 답이 있는 버전 이름. base 를 맨 앞에 둔다 (비교 기준선)."""
    names = {run for it in doc["items"] for run in it["outputs"]}
    return sorted(names, key=lambda r: (r != "base", r))


def _recorded(item: dict, run: str) -> dict:
    """그 버전의 기록. 파일에 없으면 '없음'으로 센다 (없는 문항은 통과가 아니다)."""
    return item["outputs"].get(run) or {"status": "missing", "error": "이 버전의 답이 파일에 없습니다"}


# ---------- 실험 데이터·task ----------

def build_items(doc: dict, run: str) -> list[dict]:
    """한 버전의 실험 항목. input 은 모든 버전이 같아야 한다 (Langfuse 가 입력 해시로 문항을 짝짓는다)."""
    items = []
    for it in doc["items"]:
        rec = _recorded(it, run)
        metadata = {"qid": it["qid"], "doc_id": it.get("doc_id"), "source": it.get("source"), "pages": it.get("pages"), "run": run,
                    "status": rec["status"], "error": rec.get("error"), "latency_ms": rec.get("latency_ms"),
                    "output_tokens": rec.get("output_tokens"), "input_tokens": it.get("input_tokens"),
                    "dropped_passages": it.get("dropped_passages") or None}
        items.append({"input": {"question": it["question"],
                                "passages": [{"source": p["source"], "page": p["page"], "text": p["text"]} for p in it.get("passages", [])]},
                      "expected_output": it["expected_output"],
                      "metadata": {k: v for k, v in metadata.items() if v is not None}})
    return items


def make_task(doc: dict, run: str):
    """저장된 답을 그대로 돌려주는 task (재생). 실패·없음은 이유를 적은 표시 문구를 돌려준다 (결과에서 빼지 않으려고)."""
    recorded = {it["qid"]: _recorded(it, run) for it in doc["items"]}

    def task(*, item, **kwargs):
        rec = recorded[item["metadata"]["qid"]]
        return rec["answer"] if rec["status"] == "ok" else f"[실패] {rec.get('error') or rec['status']}"

    return task


# ---------- 지표 (코드로 계산, 결정적) ----------

def _normalize(text: str) -> str:
    return re.sub(r"[^\w]", "", text or "")  # 공백·문장부호를 없애고 글자만 남긴다


def _bigrams(text: str) -> Counter:
    s = _normalize(text)
    return Counter(s[i:i + 2] for i in range(len(s) - 1)) or Counter([s] if s else [])  # 한 글자면 그 글자를 센다


def overlap_f1(output: str, expected: str) -> float:
    """글자 2-gram 겹침 F1. 조사·어미가 조금 달라도 크게 깎이지 않는다 (공백 단위 토큰 F1 보다 한국어에 알맞다)."""
    a, b = _bigrams(output), _bigrams(expected)
    common = sum((a & b).values())
    if not common:
        return 0.0
    p, r = common / sum(a.values()), common / sum(b.values())
    return 2 * p * r / (p + r)


def _numbers(text: str) -> set[str]:
    return {m.replace(",", "") for m in _NUMBER.findall(text or "")}


def number_recall(output: str, expected: str) -> float | None:
    """정답 속 숫자(기한·수치·조항 번호) 중 답변에 있는 비율. 정답에 숫자가 없으면 None (해당 없음)."""
    want = _numbers(expected)
    return len(want & _numbers(output)) / len(want) if want else None


def _ok(metadata) -> bool:
    return (metadata or {}).get("status") == "ok"


def _why(metadata) -> str:
    return (metadata or {}).get("error") or (metadata or {}).get("status") or "알 수 없음"


def overlap_evaluator(*, output, expected_output, metadata, **kwargs):
    if not (expected_output or "").strip():
        return []
    if not _ok(metadata):
        return Evaluation(name="overlap_f1", value=0.0, comment=f"실패({_why(metadata)}): 0점으로 센다")
    return Evaluation(name="overlap_f1", value=round(overlap_f1(output, expected_output), 4),
                      comment=f"글자 2-gram 겹침 F1 (정답 {len(expected_output)}자, 답변 {len(output)}자)")


def number_evaluator(*, output, expected_output, metadata, **kwargs):
    want = _numbers(expected_output)
    if not want:
        return []  # 정답에 숫자가 없으면 해당 없음
    if not _ok(metadata):
        return Evaluation(name="number_recall", value=0.0, comment=f"실패({_why(metadata)}): 0점으로 센다")
    missing = sorted(want - _numbers(output))
    return Evaluation(name="number_recall", value=round((len(want) - len(missing)) / len(want), 4),
                      comment=f"정답 속 숫자 {len(want)}개 중 {len(want) - len(missing)}개 포함" + (f", 빠진 값 {missing}" if missing else ""))


def length_evaluator(*, output, expected_output, metadata, **kwargs):
    if not _ok(metadata) or not (expected_output or "").strip():
        return []  # 답이 없으면 해당 없음
    return Evaluation(name="length_ratio", value=round(len(output.strip()) / len(expected_output.strip()), 3),
                      comment=f"답변 {len(output.strip())}자 / 정답 {len(expected_output.strip())}자 (1 에 가까울수록 비슷)")


def format_evaluator(*, output, metadata, **kwargs):
    if not _ok(metadata):
        return Evaluation(name="format_valid", value=0.0, comment=f"실패: {_why(metadata)}")
    if not (output or "").strip():
        return Evaluation(name="format_valid", value=0.0, comment="빈 답변")
    if "<think>" in output:
        return Evaluation(name="format_valid", value=0.0, comment="<think> 가 남아 있음")
    return Evaluation(name="format_valid", value=1.0, comment="정상")


def generation_evaluator(*, metadata, **kwargs):
    """Colab 에서 답을 만들 때 잰 값을 점수로 올린다 (재생 실험이라 Langfuse 가 재는 지연시간은 의미가 없다)."""
    scores = []
    for key, name in (("latency_ms", "gen_latency_ms"), ("output_tokens", "gen_output_tokens")):
        value = (metadata or {}).get(key)
        if isinstance(value, (int, float)) and not isinstance(value, bool):
            scores.append(Evaluation(name=name, value=float(value), comment="Colab 에서 답을 만들 때 기록한 값"))
    return scores


EVALUATORS = [overlap_evaluator, number_evaluator, length_evaluator, format_evaluator, generation_evaluator]


# ---------- 실행 ----------

def make_client(send: bool) -> Langfuse:
    if not send:  # 드라이런: 점수는 계산하지만 Langfuse 로는 아무것도 보내지 않는다
        return Langfuse(public_key="dry-run", secret_key="dry-run", tracing_enabled=False)
    from dotenv import load_dotenv  # 올릴 때만 .env 를 읽는다 (app 과 같은 방식)

    load_dotenv()
    missing = [k for k in ("LANGFUSE_PUBLIC_KEY", "LANGFUSE_SECRET_KEY", "LANGFUSE_BASE_URL") if not os.environ.get(k)]
    if missing:
        raise RuntimeError(f"Langfuse 설정이 비어 있습니다: {missing}. 드라이런은 --send 없이 실행")
    client = get_client()
    if not client.auth_check():
        raise RuntimeError("LANGFUSE_AUTH_FAILED: 키와 LANGFUSE_BASE_URL(지역 주소)이 같은 프로젝트인지 확인")
    return client


def run_metadata(doc: dict, run: str, note: str | None = None) -> dict[str, str]:
    """실험 metadata: 어떤 모델·어댑터·평가자 버전의 결과인지 남긴다 (나중에 비교하고 재현할 때 필요)."""
    meta = doc.get("meta", {})
    info = (meta.get("runs") or {}).get(run, {})
    checks = (meta.get("checks") or {}).get(run)
    metadata = {"model_version": run, "adapter": info.get("adapter"), "created": info.get("created"),
                "base_model": meta.get("base_model"), "base_revision": meta.get("base_revision"),
                "context": "정답 지문 제공, 검색 없음", "evaluator_version": EVALUATOR_VERSION, "note": note,
                "colab_checks": ", ".join(f"{k}={v}" for k, v in checks.items()) if checks else None}
    return {k: str(v) for k, v in metadata.items() if v is not None}


def run_all(client: Langfuse, doc: dict, runs: list[str], *, experiment: str = DEFAULT_EXPERIMENT,
            notes: dict[str, str] | None = None) -> dict:
    """버전마다 실험 한 번. 실험 이름(run_name)이 Experiments 화면의 행 이름이 된다. notes: 버전별 메모."""
    return {run: client.run_experiment(
        name=experiment, run_name=f"{run} · {experiment}",
        description=f"{run} 의 저장된 답변을 재생하고 코드 지표로 채점 (평가자 {EVALUATOR_VERSION})",
        data=build_items(doc, run), task=make_task(doc, run), evaluators=EVALUATORS,
        metadata=run_metadata(doc, run, (notes or {}).get(run))) for run in runs}


def summarize(doc: dict, results: dict) -> str:
    """지표 × 버전 평균 표. 실패·없음은 점수 0 으로 분모에 들어 있다."""
    runs = list(results)
    values: dict[str, dict[str, list[float]]] = {run: {} for run in runs}
    order: list[str] = []
    for run, result in results.items():
        for item_result in result.item_results:
            for e in item_result.evaluations:
                values[run].setdefault(e.name, []).append(float(e.value))
                if e.name not in order:
                    order.append(e.name)
    lines = [f"문항 {len(doc['items'])}개 · 지표는 모두 코드로 계산 (평가자 {EVALUATOR_VERSION})",
             f"{'metric':<20}" + "".join(f"{run:>18}" for run in runs)]
    failed = {run: sum(_recorded(it, run)["status"] != "ok" for it in doc["items"]) for run in runs}
    lines.append(f"{'failed_items':<20}" + "".join(f"{failed[run]:>18}" for run in runs))
    for name in order:
        cells = []
        for run in runs:
            vals = values[run].get(name)
            cells.append(f"{sum(vals) / len(vals):.3f} (n={len(vals)})" if vals else "-")
        lines.append(f"{name:<20}" + "".join(f"{c:>18}" for c in cells))
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")  # 콘솔 인코딩 때문에 점수표 출력이 죽지 않게
    ap = argparse.ArgumentParser(prog="python -m service.experiment", description="저장된 답변(dev_outputs.json)을 Langfuse 실험으로 돌린다")
    ap.add_argument("--file", type=Path, help="dev_outputs.json (기본: artifacts/finetune/sft_run/dev_outputs.json)")
    ap.add_argument("--runs", nargs="+", help="돌릴 버전 (기본: 파일에 있는 전부)")
    ap.add_argument("--name", default=DEFAULT_EXPERIMENT, help="실험 이름 (run_name 은 '<버전> · <이름>')")
    ap.add_argument("--note", action="append", default=[], metavar="버전=메모",
                    help='그 버전의 실험 metadata 에 남길 메모. 여러 번 쓸 수 있다 (예: --note "sft-v1=lr 1e-3, 0.5에폭")')
    ap.add_argument("--send", action="store_true", help="Langfuse 로 실제로 올린다 (기본은 드라이런)")
    args = ap.parse_args(argv)

    path = args.file or artifacts_dir("finetune", "sft_run", "dev_outputs.json")
    doc = load_outputs(path)
    runs = args.runs or run_names(doc)
    unknown = [r for r in runs if r not in run_names(doc)]
    if unknown:
        raise DataValidationError(f"파일에 없는 버전: {unknown} (있는 버전: {run_names(doc)})")
    notes = {}
    for text in args.note:
        run, sep, memo = text.partition("=")
        if not sep or run not in runs:
            raise DataValidationError(f"--note 는 '버전=메모' 형식이고 버전은 {runs} 중 하나여야 합니다: {text!r}")
        notes[run] = memo
    client = make_client(args.send)
    if args.send:
        print(f"Langfuse 로 보냅니다: 문항 {len(doc['items'])}개 x 버전 {runs} (질문·지문·정답·답변이 프로젝트로 전송됩니다)")
    results = run_all(client, doc, runs, experiment=args.name, notes=notes)
    print(summarize(doc, results))
    if args.send:
        client.flush()
        print("올렸습니다. Langfuse > Experiments 에서 버전을 골라 비교하세요 (기준선: base).")
    else:
        print("드라이런: Langfuse 로 아무것도 보내지 않았습니다. 올리려면 --send")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
