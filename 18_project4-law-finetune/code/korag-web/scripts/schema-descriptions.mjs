// 계약(openapi.json)에 아직 description 이 없는 컴포넌트 · 필드의 설명. gen-schemas.mjs 가 생성 타입의 JSDoc 으로 넣는다.
// 키는 "컴포넌트" 또는 "컴포넌트.필드"(서버 형식 이름)다. 없는 컴포넌트 · 필드를 가리키면 생성이 멈춘다.
// 서비스가 계약에 description 을 넣으면 그 항목은 여기서 지운다 (둘 다 있으면 생성이 멈추고 지울 항목을 알려 준다).
// 원본: kant-proj4-team5 packages/common/src/common/types.py 의 QueryRequest · QueryResponse · Source 주석

/** 계약에 아직 없는 설명 */
export const DESCRIPTIONS = {
  "QueryRequest.question": "사용자 질문 (앞뒤 공백 제거 후 1~500자)",

  "Source.source": "PDF 파일명",
  "Source.page": "쪽 번호 (1부터). 여러 쪽에 걸친 지문은 첫 쪽",
  "Source.pages": "지문이 걸친 쪽 전부 (오름차순). 비어 있으면 page 한 쪽으로 본다",
  "Source.chunk_id": "지문 id. 화면에 보이지 않는다",

  "QueryResponse.request_id": "요청 id (입력 오류면 '-')",
  "QueryResponse.status": "answered: 답변 / no_context: 검색 결과 없음(모델 미호출) / error: 오류",
  "QueryResponse.answer": "답변 또는 사용자 안내 문구",
  "QueryResponse.sources": "실제로 모델 입력에 들어간 지문의 출처. answered 일 때만",
  "QueryResponse.model_version": "base | sft | dpo | mock",
  "QueryResponse.model_name": "실제 호출한 모델명",
  "QueryResponse.latency_ms": "요청 전체 처리 시간 (ms)",
  "QueryResponse.trace_id": "Langfuse trace id (기록을 끄면 null)",
  "QueryResponse.error_code": "status=error 일 때 오류 코드 (invalid_input 등). 로그용",
};
