# korag-web — KoRAG 법령 문서 Q&A 화면

## 범위

질문 입력, 답변 · 출처 · 모델 버전 · 처리 시간 표시, 대화 목록(브라우저 저장). 백엔드는 팀 저장소 `korag-law-finetune` 의 FastAPI 서비스다.

`server/`는 화면 로그만 받아 `logs/`의 날짜별 파일에 저장하는 Node.js(winston) 서버다. 질문·답변 요청은 거치지 않는다. `/client-logs`는 이 저장소 안의 약속이라 `contracts/openapi.json`에 넣지 않는다. 질문·답변은 로그로 보내지 않는다(`src/lib/logger.ts`).

## 소비하는 계약

- `contracts/openapi.json`(`/health`, `/query`)이 유일한 약속이다. **TS 타입은 이 파일에서 생성**하고 손으로 따로 쓰지 않는다 (`npm run gen:api`).
- 백엔드 계약이 바뀌면 백엔드를 띄우고 `npm run fetch:api` 로 받아 다시 생성한다.
- 개발 중 화면은 백엔드의 `MODEL_VERSION=mock` 으로 확인한다. 클라이언트 쪽에 따로 목업을 두지 않는다.
- 목업이 만들지 못하는 상태(`status=error` 등)는 `contracts/examples/*.json`을 돌려주는 가짜 클라이언트로 테스트에서 확인한다.

## 화면 책임

| status | 화면 |
|---|---|
| `answered` | 답변 + 출처(PDF 파일명 · 쪽) |
| `no_context` | 근거 지문이 없다는 안내. 오류처럼 보이지 않게 구분 |
| `error` | 사용자용 오류 문구. `error_code`는 로그용 |

- 상태 판단, 출처 매핑, 점수 계산은 하지 않는다. 서버가 준 값을 보여준다.
- 오류 처리: 422(입력 검증, `invalid_input`), 5xx(`status=error` 본문). 질문은 최대 500자라 입력 단계에서 막는다.
- 모르는 값(`latency_ms` 등)은 `null`이니 0으로 표시하지 않는다.

## 확인

PR 전에 `npm run check:api` · `lint` · `format:check` · `typecheck` · `build` · `test` 를 돌린다. 테스트 파일은 로컬에서만 쓰고 커밋하지 않는다(`.gitignore`).
