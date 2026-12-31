// 이 파일은 scripts/gen-schemas.mjs 가 contracts/openapi.json 에서 만든다. 손으로 고치지 않는다 (npm run gen:api).
// 서버 형식(snake_case) zod 스키마(*Raw), 화면 타입(camelCase), 서버 → 화면 변환 함수(to*), 화면 → 서버 요청 본문 함수(to*Body),
// 요청 제약 상수(*_MAX_LENGTH · *_PATTERN · *_MAXIMUM).

import { z } from "zod";

import type { components } from "./openapi";

type Schemas = components["schemas"];

/** QueryRequest.question 최대 길이 (계약 maxLength) */
export const QUERY_REQUEST_QUESTION_MAX_LENGTH = 500;

/** QueryRequest.question 최소 길이 (계약 minLength) */
export const QUERY_REQUEST_QUESTION_MIN_LENGTH = 1;

/** POST /query 본문. 사용자는 질문만 보낸다. · QueryRequest 화면 형식 (요청). 선택 여부는 계약 그대로다 */
export interface QueryRequestInput {
  /** 사용자 질문 (앞뒤 공백 제거 후 1~500자) */
  question: string;
}

/** QueryRequest 화면 형식 → 서버 형식 요청 본문 */
export function toQueryRequestBody(request: QueryRequestInput): Schemas["QueryRequest"] {
  return {
    question: request.question,
  };
}

/** 답변 근거 출처 (실제로 모델 입력에 들어간 지문만). */
export const sourceRaw = z.object({
  source: z.string(),
  page: z.number().int(),
  pages: z.array(z.number().int()).default([]),
  chunk_id: z.string(),
});

/** 답변 근거 출처 (실제로 모델 입력에 들어간 지문만). */
export interface Source {
  /** PDF 파일명 */
  source: string;
  /** 쪽 번호 (1부터). 여러 쪽에 걸친 지문은 첫 쪽 */
  page: number;
  /** 지문이 걸친 쪽 전부 (오름차순). 비어 있으면 page 한 쪽으로 본다 */
  pages: number[];
  /** 지문 id. 화면에 보이지 않는다 */
  chunkId: string;
}

/** Source 서버 형식 → 화면 형식 */
export function toSource(raw: z.output<typeof sourceRaw>): Source {
  return {
    source: raw.source,
    page: raw.page,
    pages: raw.pages,
    chunkId: raw.chunk_id,
  };
}

/** POST /query 응답. 오류(4xx/5xx)도 같은 형식이다. */
export const queryResponseRaw = z.object({
  request_id: z.string(),
  status: z.enum(["answered", "no_context", "error"]),
  answer: z.string(),
  sources: z.array(sourceRaw).default([]),
  model_version: z.string().nullable().optional(),
  model_name: z.string().nullable().optional(),
  latency_ms: z.number().nullable().optional(),
  trace_id: z.string().nullable().optional(),
  error_code: z.string().nullable().optional(),
});

/** POST /query 응답. 오류(4xx/5xx)도 같은 형식이다. */
export interface QueryResponse {
  /** 요청 id (입력 오류면 '-') */
  requestId: string;
  /** answered: 답변 / no_context: 검색 결과 없음(모델 미호출) / error: 오류 */
  status: "answered" | "no_context" | "error";
  /** 답변 또는 사용자 안내 문구 */
  answer: string;
  /** 실제로 모델 입력에 들어간 지문의 출처. answered 일 때만 */
  sources: Source[];
  /** base | sft | dpo | mock · 서버가 보내지 않으면 null */
  modelVersion: string | null;
  /** 실제 호출한 모델명 · 서버가 보내지 않으면 null */
  modelName: string | null;
  /** 요청 전체 처리 시간 (ms) · 서버가 보내지 않으면 null */
  latencyMs: number | null;
  /** Langfuse trace id (기록을 끄면 null) · 서버가 보내지 않으면 null */
  traceId: string | null;
  /** status=error 일 때 오류 코드 (invalid_input 등). 로그용 · 서버가 보내지 않으면 null */
  errorCode: string | null;
}

/** QueryResponse 서버 형식 → 화면 형식 */
export function toQueryResponse(raw: z.output<typeof queryResponseRaw>): QueryResponse {
  return {
    requestId: raw.request_id,
    status: raw.status,
    answer: raw.answer,
    sources: raw.sources.map((item) => toSource(item)),
    modelVersion: raw.model_version ?? null,
    modelName: raw.model_name ?? null,
    latencyMs: raw.latency_ms ?? null,
    traceId: raw.trace_id ?? null,
    errorCode: raw.error_code ?? null,
  };
}

// 생성한 스키마가 openapi-typescript 의 타입(openapi.d.ts)과 같은지 컴파일 때 확인한다 (생성 스크립트의 실수를 잡는다)
type Mutual<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Same<A, B> = Mutual<A, B> extends true ? Mutual<keyof A, keyof B> : false;
type Expect<T extends true> = T;
/** 생성 결과 확인용 (값으로 쓰지 않는다) */
export type GeneratedMatchesContract = [
  Expect<Same<z.output<typeof sourceRaw>, Schemas["Source"]>>,
  Expect<Same<z.output<typeof queryResponseRaw>, Schemas["QueryResponse"]>>,
];
