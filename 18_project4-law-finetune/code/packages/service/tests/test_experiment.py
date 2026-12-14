"""Langfuse 실험 실행 테스트 (담당: 서비스). 네트워크 없이: 드라이런 클라이언트(아무것도 보내지 않음)로 실제 run_experiment 를 돌린다."""

import json

import pytest

from common.errors import DataValidationError
from service.experiment import (EVALUATOR_VERSION, EVALUATORS, build_items, format_evaluator, generation_evaluator, length_evaluator,
                                load_outputs, main, make_client, make_task, number_evaluator, number_recall, overlap_evaluator, overlap_f1,
                                run_all, run_metadata, run_names, summarize)


def _ok(answer, latency=1200, tokens=30):
    return {"status": "ok", "answer": answer, "latency_ms": latency, "output_tokens": tokens}


def _doc():
    """Colab 9번 셀이 만드는 파일과 같은 모양. q2 의 sft-v1 은 생성 실패, q3 는 base 가 입력 초과, sft-v1 은 파일에 없음."""
    def item(qid, question, expected, outputs, page):
        return {"qid": qid, "question": question, "expected_output": expected, "doc_id": "d1", "source": "a.pdf", "pages": [page],
                "passages": [{"chunk_id": f"c{page}", "source": "a.pdf", "page": page, "text": f"{qid} 지문 본문"}],
                "dropped_passages": [], "input_tokens": 100, "outputs": outputs}

    return {"meta": {"base_model": "m", "base_revision": "r",
                     "runs": {"base": {"adapter": None}, "sft-v1": {"adapter": "/x/adapter", "created": "2026-12-02T00:00:00"}},
                     "checks": {"sft-v1": {"base_equals_cell4": True, "sft_equals_cell7": True}}},
            "items": [
                item("q1", "기한은?", "30일 이내에 신청해야 합니다.", {"base": _ok("신청은 30일 이내에 한다."), "sft-v1": _ok("30일 이내에 신청해야 합니다.")}, 1),
                item("q2", "대상은?", "전 직원입니다.", {"base": _ok("대상은 전 직원이다."),
                                                     "sft-v1": {"status": "error", "error": "답변이 256토큰에서 끝나지 않았습니다"}}, 2),
                item("q3", "절차는?", "7일 이내, 3일 전까지 합니다.", {"base": {"status": "error", "error": "input_too_long: 한도 초과"}}, 3)]}


def _write(tmp_path, doc=None):
    path = tmp_path / "dev_outputs.json"
    path.write_text(json.dumps(doc or _doc(), ensure_ascii=False), encoding="utf-8")
    return path


def _scores(result):
    """실험 결과 → {qid: {지표: 값}}"""
    return {r.item["metadata"]["qid"]: {e.name: e.value for e in r.evaluations} for r in result.item_results}


# ---------- 지표 ----------

def test_overlap_f1_ignores_spaces_and_punctuation():
    assert overlap_f1("30일 이내에 신청한다.", "30일이내에신청한다") == 1.0
    assert overlap_f1("가나다라", "마바사아") == 0.0
    assert 0.0 < overlap_f1("신청은 30일 이내에 한다.", "30일 이내에 신청해야 합니다.") < 1.0
    assert overlap_f1("가", "가") == 1.0 and overlap_f1("", "가나") == 0.0  # 한 글자·빈 답도 계산이 깨지지 않는다


def test_number_recall():
    assert number_recall("7일 이내에 1000원", "7일, 1,000원") == 1.0  # 쉼표는 같은 숫자로
    assert number_recall("7일", "7일, 3일 전") == 0.5
    assert number_recall("아무 숫자 없음", "숫자 없는 정답") is None  # 정답에 숫자가 없으면 해당 없음


def test_failures_are_zero_and_not_applicable_metrics_are_skipped():
    bad = {"status": "error", "error": "input_too_long: 한도 초과"}
    ok = {"status": "ok", "latency_ms": 900, "output_tokens": 12}
    kw = {"input": None, "output": "[실패] x", "expected_output": "7일 이내"}
    assert overlap_evaluator(**kw, metadata=bad).value == 0.0
    assert number_evaluator(**kw, metadata=bad).value == 0.0
    assert format_evaluator(**kw, metadata=bad).value == 0.0
    assert length_evaluator(**kw, metadata=bad) == [] and generation_evaluator(metadata=bad) == []  # 답이 없으면 해당 없음
    assert number_evaluator(input=None, output="x", expected_output="숫자 없음", metadata=ok) == []
    assert {e.name: e.value for e in generation_evaluator(metadata=ok)} == {"gen_latency_ms": 900.0, "gen_output_tokens": 12.0}
    assert format_evaluator(input=None, output="  ", expected_output="a", metadata=ok).value == 0.0
    assert format_evaluator(input=None, output="<think>x</think>답", expected_output="a", metadata=ok).value == 0.0
    assert format_evaluator(input=None, output="답", expected_output="a", metadata=ok).value == 1.0


# ---------- 실험 데이터 ----------

def test_input_is_identical_across_runs_and_has_no_answer():
    doc = _doc()
    base, sft = build_items(doc, "base"), build_items(doc, "sft-v1")
    assert [i["input"] for i in base] == [i["input"] for i in sft]  # Langfuse 가 입력 해시로 문항을 짝짓는다
    assert [i["metadata"]["status"] for i in sft] == ["ok", "error", "missing"]  # 파일에 없으면 missing
    assert base[0]["metadata"]["latency_ms"] != sft[0]["metadata"]["latency_ms"] or base[0]["metadata"]["run"] != sft[0]["metadata"]["run"]
    for it, src in zip(base, doc["items"]):
        assert src["expected_output"] not in json.dumps(it["input"], ensure_ascii=False)  # 정답은 입력에 없다
        assert it["expected_output"] == src["expected_output"]


def test_task_replays_answer_or_marks_failure():
    doc = _doc()
    task = make_task(doc, "sft-v1")
    items = build_items(doc, "sft-v1")
    assert task(item=items[0]) == "30일 이내에 신청해야 합니다."
    assert task(item=items[1]).startswith("[실패] 답변이 256토큰")
    assert task(item=items[2]).startswith("[실패] 이 버전의 답이 파일에 없습니다")


def test_run_names_puts_base_first():
    assert run_names(_doc()) == ["base", "sft-v1"]


# ---------- 파일 검증 ----------

def test_load_outputs_accepts_valid_file(tmp_path):
    assert len(load_outputs(_write(tmp_path))["items"]) == 3


@pytest.mark.parametrize("mutate, message", [
    (lambda d: d.update(items=[]), "items 가 비어"),
    (lambda d: d["items"][0].update(expected_output=" "), "expected_output"),
    (lambda d: d["items"][0].update(outputs=None), "outputs"),
    (lambda d: d["items"].append(dict(d["items"][0])), "두 번 나옵니다"),
    (lambda d: d["items"][0]["outputs"]["base"].update(status="weird"), "status"),
    (lambda d: d["items"][0]["outputs"]["base"].pop("answer"), "answer"),
])
def test_load_outputs_rejects_broken_file(tmp_path, mutate, message):
    doc = _doc()
    mutate(doc)
    with pytest.raises(DataValidationError, match=message):
        load_outputs(_write(tmp_path, doc))


# ---------- 실행 (드라이런: 아무것도 보내지 않지만 점수는 실제로 계산한다) ----------

def test_dry_run_keeps_every_item_in_the_denominator():
    doc = _doc()
    client = make_client(send=False)
    assert client._tracing_enabled is False
    results = run_all(client, doc, ["base", "sft-v1"])
    base, sft = _scores(results["base"]), _scores(results["sft-v1"])
    assert len(results["base"].item_results) == len(results["sft-v1"].item_results) == 3  # 실패·없음도 빠지지 않는다
    assert [base[q]["format_valid"] for q in ("q1", "q2", "q3")] == [1.0, 1.0, 0.0]
    assert [sft[q]["format_valid"] for q in ("q1", "q2", "q3")] == [1.0, 0.0, 0.0]  # 생성 실패·파일에 없음 = 0점
    assert sft["q1"]["overlap_f1"] == 1.0 and sft["q2"]["overlap_f1"] == 0.0 and sft["q3"]["overlap_f1"] == 0.0
    assert "number_recall" not in base["q2"] and base["q3"]["number_recall"] == 0.0  # 숫자 없는 정답은 해당 없음, 실패는 0점
    assert "length_ratio" not in sft["q3"] and "gen_latency_ms" not in sft["q2"]


def test_summarize_shows_failed_items_and_means():
    doc = _doc()
    text = summarize(doc, run_all(make_client(send=False), doc, ["base", "sft-v1"]))
    lines = {line.split()[0]: line for line in text.splitlines() if line and not line.startswith("문항")}
    assert lines["failed_items"].split()[1:] == ["1", "2"]  # base 1건, sft-v1 2건 (생성 실패 + 없음)
    assert "0.667 (n=3)" in lines["format_valid"] and "0.333 (n=3)" in lines["format_valid"]


def test_run_metadata_keeps_note_only_on_its_own_run():
    doc = _doc()
    sft, base = run_metadata(doc, "sft-v1", "lr 1e-3, 0.5에폭"), run_metadata(doc, "base")
    assert sft["note"] == "lr 1e-3, 0.5에폭" and "note" not in base  # 메모가 다른 버전에 붙지 않는다
    assert sft["adapter"] == "/x/adapter" and "adapter" not in base  # base 는 어댑터가 없다
    assert sft["colab_checks"] == "base_equals_cell4=True, sft_equals_cell7=True" and "colab_checks" not in base
    assert sft["evaluator_version"] == EVALUATOR_VERSION and all(isinstance(v, str) for v in {**sft, **base}.values())


def test_main_note_format(tmp_path, capsys):
    path = _write(tmp_path)
    assert main(["--file", str(path), "--note", "sft-v1=lr=1e-3, 0.5에폭"]) == 0  # 메모 안의 '=' 는 그대로 둔다
    for bad in ("nope=x", "메모만 있음"):
        with pytest.raises(DataValidationError, match="버전=메모"):
            main(["--file", str(path), "--note", bad])


def test_evaluator_list_is_complete():
    names = {e.__name__ for e in EVALUATORS}
    assert names == {"overlap_evaluator", "number_evaluator", "length_evaluator", "format_evaluator", "generation_evaluator"}


# ---------- 명령줄 ----------

def test_main_dry_run_prints_table_and_sends_nothing(tmp_path, capsys):
    assert main(["--file", str(_write(tmp_path))]) == 0
    out = capsys.readouterr().out
    assert "overlap_f1" in out and "base" in out and "sft-v1" in out
    assert "드라이런" in out and "올렸습니다" not in out


def test_main_rejects_unknown_run(tmp_path):
    with pytest.raises(DataValidationError, match="파일에 없는 버전"):
        main(["--file", str(_write(tmp_path)), "--runs", "nope"])


def test_send_without_keys_stops_before_sending(tmp_path, monkeypatch):
    monkeypatch.setattr("dotenv.load_dotenv", lambda *a, **k: False)  # 진짜 .env 를 읽지 않게
    for k in ("LANGFUSE_PUBLIC_KEY", "LANGFUSE_SECRET_KEY", "LANGFUSE_BASE_URL"):
        monkeypatch.delenv(k, raising=False)
    with pytest.raises(RuntimeError, match="LANGFUSE_PUBLIC_KEY"):
        main(["--file", str(_write(tmp_path)), "--send"])


def test_send_stops_when_auth_fails(tmp_path, monkeypatch):
    monkeypatch.setattr("dotenv.load_dotenv", lambda *a, **k: False)
    for k in ("LANGFUSE_PUBLIC_KEY", "LANGFUSE_SECRET_KEY", "LANGFUSE_BASE_URL"):
        monkeypatch.setenv(k, "x")

    class _AuthFails:
        def auth_check(self):
            return False

    monkeypatch.setattr("service.experiment.get_client", lambda: _AuthFails())
    with pytest.raises(RuntimeError, match="LANGFUSE_AUTH_FAILED"):
        main(["--file", str(_write(tmp_path)), "--send"])
