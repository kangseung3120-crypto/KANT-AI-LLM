import { memo, useEffect, useRef } from "react";

import { AssistantMessage } from "./messages/AssistantMessage";
import { UserMessage } from "./messages/UserMessage";
import type { Message } from "../lib/chat";

// 시연용 예시 질문. 첫째는 서비스 소개 질문이다. 둘째 · 셋째는 개발 문항(최종 평가 문항 아님)에서 골랐다:
// 둘째는 학습 모델이 원문대로 답한 문항, 셋째는 학습 뒤 답에서 통보 절차 일부가 빠진(악화) 문항이다. 마지막은 범위 밖 질문이다
const EXAMPLES = [
  "너는 무슨일을 할 수 있어?",
  "국가와 지방자치단체가 발달장애인을 위한 교육과정을 운영하기 위해 예산 지원이 가능한 이유는 무엇인가요?",
  "행정안전부장관과 국세청장이 종합부동산세 관련 납세의무자를 확인하는 절차는 무엇인가요?",
  "오늘 저녁 메뉴 추천해 줘",
];

interface ChatViewProps {
  messages: Message[];
  /** 빈 대화의 예시 질문을 눌렀을 때 */
  onPickExample: (text: string) => void;
}

interface EmptyStateProps {
  onPickExample: (text: string) => void;
}

function EmptyState({ onPickExample }: EmptyStateProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-6 text-center">
      {/* justify-center 로 가운데에 두면 화면이 낮을 때 넘친 위쪽을 스크롤로 볼 수 없어 my-auto 를 쓴다 */}
      <div className="my-auto flex flex-col items-center gap-6">
        <div>
          <h2 className="text-xl font-semibold">무엇이 궁금하신가요?</h2>
          <p className="mt-2 text-sm text-zinc-500">
            법령 · 법령해석사례집 PDF 에서 근거 지문을 찾아 답과 출처(PDF 파일명 · 쪽)를 돌려줍니다.
          </p>
        </div>
        <ul className="flex w-full max-w-md flex-col gap-2">
          {EXAMPLES.map((text) => (
            <li key={text}>
              <button
                type="button"
                onClick={() => onPickExample(text)}
                className="w-full rounded-xl border border-zinc-200 px-4 py-2.5 text-left text-sm text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                {text}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ChatViewInner({ messages, onPickExample }: ChatViewProps) {
  const endRef = useRef<HTMLDivElement>(null);
  const lastRef = useRef<HTMLDivElement>(null);
  const last = messages.at(-1);
  const isAnswerDone = last?.role === "assistant" && last.state !== "pending";

  // 답이 오면 메시지 수는 그대로라(기다리는 중 → 답) 마지막 답의 상태도 본다.
  // 긴 답은 맨 아래로 내리면 결론이 위로 밀려나므로 답의 처음에 맞춘다 (짧으면 결국 맨 아래까지 내려간다)
  useEffect(() => {
    if (isAnswerDone) {
      lastRef.current?.scrollIntoView({ block: "start" });
    } else {
      endRef.current?.scrollIntoView({ block: "end" });
    }
  }, [messages.length, isAnswerDone]);

  if (messages.length === 0) {
    return <EmptyState onPickExample={onPickExample} />;
  }
  // relative 가 없으면 안쪽 절대 위치 요소(sr-only 라벨)가 이 영역에 잘리지 않고 문서 높이를 늘려 페이지 전체가 스크롤된다.
  // role=log 는 새로 붙는 메시지만 스크린 리더에 알린다 (답변 도착 · 오류. 지난 대화를 열 때는 다시 읽지 않는다)
  return (
    <div className="relative min-h-0 flex-1 overflow-y-auto" role="log" aria-label="대화">
      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
        {messages.map((m) => (
          <div key={m.id} ref={m === last ? lastRef : undefined} className="scroll-mt-6">
            {m.role === "user" ? <UserMessage message={m} /> : <AssistantMessage message={m} />}
          </div>
        ))}
        <div ref={endRef} />
      </div>
    </div>
  );
}

/**
 * 질문 · 답변 목록. 질문을 보내면 맨 아래로, 답이 오면 그 답의 처음(결론)이 보이게 내린다.
 * 대화가 길 수 있어 memo 로 감싼다 (입력창에 칠 때마다 다시 그리지 않게). 넘기는 핸들러는 고정해서 넘긴다
 */
export const ChatView = memo(ChatViewInner);
