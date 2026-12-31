// 화면 안에서 쓰는 API 데이터 형식 (camelCase).
// 계약 모양(타입 · 요청 제약 · 설명)은 contracts/openapi.json 에서 생성한 generated/schemas.generated.ts 가 원본이다
// (npm run gen:api. 계약에 없는 설명은 scripts/schema-descriptions.mjs). 여기에는 화면 쪽 이름과 약속만 둔다.

import type { QueryResponse } from "./generated/schemas.generated";

export { QUERY_REQUEST_QUESTION_MAX_LENGTH } from "./generated/schemas.generated";
export type {
  QueryRequestInput as QueryRequest,
  QueryResponse,
  Source,
} from "./generated/schemas.generated";

/** 응답 상태: 답변 / 검색 결과 없음(모델 미호출) / 오류 */
export type AnswerStatus = QueryResponse["status"];

/** AnswerStatus 값 목록 (계약 QueryResponse.status 의 enum 과 같아야 한다) */
export const ANSWER_STATUSES = [
  "answered",
  "no_context",
  "error",
] as const satisfies readonly AnswerStatus[];

/**
 * GET /health 응답. 서비스가 응답 모델을 두지 않아(dict) openapi.json 에 모양이 없다.
 * service/router.py · app/api.py 기준: {"status": "ok", "model_version": ..., "tracing": ...}
 */
export interface HealthResponse {
  status: string;
  /** base | sft | dpo | mock. 모르면 null */
  modelVersion: string | null;
  /** Langfuse 기록을 켰는지. 모르면 null */
  tracing: boolean | null;
}
