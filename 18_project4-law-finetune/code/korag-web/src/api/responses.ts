// 서버 응답(HTTP 상태 + 본문)을 화면 형식으로 읽는다.
// 본문은 JSON 으로 읽은 값이다. JSON 이 아니면(프록시 오류 페이지 · 빈 본문) undefined 를 넘긴다.

import { RequestError } from "./client";
import { healthSchema, queryResponseSchema } from "./schemas";
import type { HealthResponse, QueryResponse } from "./types";

const HTTP_OK = 200;

/** 받은 HTTP 응답 */
export interface HttpResult {
  status: number;
  /** JSON 으로 읽은 본문. JSON 이 아니면 undefined */
  body: unknown;
}

/** 기대한 본문을 받지 못함: 본문이 없으면 서버에 닿지 못한 것(network), 다른 JSON 이면 계약 위반(bad_response) */
function unreachable(status: number, body: unknown, what: string): RequestError {
  return body === undefined
    ? new RequestError("network", `${what}을(를) 받지 못했습니다 (HTTP ${status}, 본문 없음)`)
    : new RequestError("bad_response", `${what} 응답이 계약과 다릅니다 (HTTP ${status})`);
}

/**
 * GET /health 응답을 읽는다.
 *
 * @throws RequestError 200 이 아니거나(network · bad_response) 형식이 계약과 다를 때(bad_response)
 */
export function readHealth({ status, body }: HttpResult): HealthResponse {
  if (status !== HTTP_OK) {
    throw unreachable(status, body, "서버 상태");
  }
  const parsed = healthSchema.safeParse(body);
  if (!parsed.success) {
    throw new RequestError("bad_response", "서버 상태 응답이 계약과 다릅니다", {
      cause: parsed.error,
    });
  }
  return parsed.data;
}

/**
 * POST /query 응답을 읽는다. 서버가 status="error" 로 답했으면(입력 오류 422 포함) 그대로 돌려준다.
 * 오류별 HTTP 상태는 서버의 일이라 확인하지 않고, 본문이 계약에 맞으면 서버가 준 대로 보여 준다.
 *
 * @throws RequestError 서버에 닿지 못함(network), 본문이 계약과 다름(bad_response)
 */
export function readQueryResponse({ status, body }: HttpResult): QueryResponse {
  const parsed = queryResponseSchema.safeParse(body);
  if (!parsed.success) {
    if (status !== HTTP_OK) {
      throw unreachable(status, body, "질문 응답");
    }
    throw new RequestError("bad_response", "질문 응답이 계약과 다릅니다", { cause: parsed.error });
  }
  return parsed.data;
}
