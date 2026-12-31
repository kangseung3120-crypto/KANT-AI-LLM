// 서버 응답 검증 · 변환. 계약 모양 검증과 camelCase 변환은 생성 코드(generated/schemas.generated.ts)가 한다.
// 여기서는 openapi.json 에 나오지 않는 계약 불변식과, 모양이 없는 /health 응답만 덧붙인다.

import { z } from "zod";

import { queryResponseRaw, toQueryResponse } from "./generated/schemas.generated";
import type { HealthResponse } from "./types";

/** 화면 형식 요청 → 서버 형식 본문 (POST /query) */
export { toQueryRequestBody as toQueryBody } from "./generated/schemas.generated";

/** GET /health. 모르는 키는 버린다. status 만 반드시 있다 */
export const healthSchema = z
  .object({
    status: z.string(),
    model_version: z.string().nullable().optional(),
    tracing: z.boolean().nullable().optional(),
  })
  .transform((raw): HealthResponse => ({
    status: raw.status,
    modelVersion: raw.model_version ?? null,
    tracing: raw.tracing ?? null,
  }));

/** POST /query 응답. 200(answered · no_context)과 오류 상태 코드(4xx · 5xx, status=error) 모두 이 모양이다 */
export const queryResponseSchema = queryResponseRaw
  // 계약 불변식 (common.types.QueryResponse 주석). 어기면 서버 버그라 bad_response 로 드러낸다
  .superRefine((raw, ctx) => {
    if ((raw.status === "error") !== (raw.error_code != null)) {
      ctx.addIssue({
        code: "custom",
        message: "error_code 는 status=error 일 때만, 그리고 반드시 있어야 한다",
      });
    }
    if (raw.status !== "answered" && raw.sources.length > 0) {
      ctx.addIssue({ code: "custom", message: "sources 는 answered 일 때만 있어야 한다" });
    }
  })
  .transform(toQueryResponse);
