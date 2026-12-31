// 답변 본문을 읽기 좋게 문단으로 나눈다. 서버 답은 한 덩어리로 오므로 화면에서만 나누고, 글자는 바꾸지 않는다.

/** 이 글자 수 이하인 답은 나누지 않는다 (한두 문장짜리 짧은 답) */
export const SPLIT_MIN_LENGTH = 80;

// 문장 끝(. ? !) 뒤의 공백. "1.5" 처럼 공백이 없는 점은 나누지 않는다
const SENTENCE_END = /(?<=[.?!])\s+/;

// ① ~ ⑳ 번호 앞. 번호로 나열한 답은 번호마다 줄을 바꾼다
const CIRCLED_NUMBER = /\s*(?=[①-⑳])/;

/** 답변을 화면에 그릴 문단 목록으로 나눈다. 서버가 넣은 줄바꿈이 있으면 그대로 따른다 */
export function splitAnswer(text: string): string[] {
  const trimmed = text.trim();
  if (trimmed.includes("\n")) {
    return trimmed
      .split(/\n+/)
      .map((line) => line.trim())
      .filter((line) => line !== "");
  }
  if (trimmed.length <= SPLIT_MIN_LENGTH) {
    return [trimmed];
  }
  return trimmed
    .split(CIRCLED_NUMBER)
    .flatMap((part) => part.split(SENTENCE_END))
    .map((part) => part.trim())
    .filter((part) => part !== "");
}
