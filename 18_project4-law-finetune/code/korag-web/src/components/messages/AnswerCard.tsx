import type { ReactNode } from "react";

import { splitAnswer } from "../../lib/answerText";
import type { Answer } from "../../lib/chat";
import { Citations } from "../Citations";

interface AnswerCardProps {
  answer: Answer;
}

interface SectionProps {
  title: string;
  children: ReactNode;
}

function Section({ title, children }: SectionProps) {
  return (
    <section className="space-y-1 text-sm">
      <h3 className="text-xs font-semibold opacity-70">{title}</h3>
      {children}
    </section>
  );
}

/** 처리 시간 표시. 모르면(null) 숨긴다 (0 으로 채우지 않는다) */
function latencyText(ms: number | null): string | null {
  if (ms === null) {
    return null;
  }
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}초` : `${Math.round(ms)}ms`;
}

/** 답변 아래 작은 글씨: 모델 버전 · 모델명 · 처리 시간 (서버가 준 값만) */
function MetaLine({ answer }: AnswerCardProps) {
  const parts = [answer.modelVersion, answer.modelName, latencyText(answer.latencyMs)].filter(
    (p): p is string => p !== null && p !== "",
  );
  if (parts.length === 0) {
    return null;
  }
  return (
    <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">{parts.join(" · ")}</p>
  );
}

/**
 * 답변 본문 (error 는 ErrorMessage 가 그린다).
 * - answered: 답변 → 출처(PDF 파일명 · n쪽)
 * - no_context: 검색 결과가 없어 모델을 부르지 않은 경우. 노란 상자로 오류(빨간 상자)와 구분한다
 */
export function AnswerCard({ answer }: AnswerCardProps) {
  if (answer.status === "no_context") {
    return (
      <div className="space-y-2">
        <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          <p className="text-sm font-semibold">근거 문서를 찾지 못했습니다</p>
          <p className="text-sm break-words whitespace-pre-wrap">{answer.answer}</p>
        </div>
        <MetaLine answer={answer} />
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <Section title="답변">
        {/* 긴 답은 문장 · 번호마다 줄을 바꿔 읽기 쉽게 한다 (글자는 바꾸지 않는다). 줄은 whitespace-pre-line 이 그린다 */}
        <p className="leading-relaxed break-words whitespace-pre-line">
          {splitAnswer(answer.answer).join("\n")}
        </p>
      </Section>
      <Section title="출처">
        <Citations sources={answer.sources} />
      </Section>
      <MetaLine answer={answer} />
    </div>
  );
}
