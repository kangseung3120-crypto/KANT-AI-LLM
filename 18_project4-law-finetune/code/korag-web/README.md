# korag-web — KoRAG 법령 문서 Q&A 화면

질문을 입력하면 팀 백엔드([korag-law-finetune](https://github.com/kant-proj4-team5/korag-law-finetune))의 `/query` 를 불러 답변 · 출처(PDF 파일명 · 쪽) · 모델 버전 · 처리 시간을 보여 주는 화면입니다.

| 컨테이너     | 하는 일                                            | 주소                         |
| ------------ | -------------------------------------------------- | ---------------------------- |
| `web`        | 화면(nginx). `/health` · `/query` 를 `api` 로 넘김 | <http://127.0.0.1:3100>      |
| `api`        | 백엔드 저장소의 `api` 서비스를 그대로 가져와 띄움  | <http://127.0.0.1:8100/docs> |
| `log-server` | 화면에서 난 경고 · 오류를 `logs/` 에 저장          | 밖으로 열지 않음             |

## 도커로 실행하기

[Docker](https://docs.docker.com/get-docker/)가 필요합니다.

### 1. 두 저장소를 같은 폴더에 받기

```bash
git clone https://github.com/kant-proj4-team5/korag-law-finetune.git
git clone https://github.com/kant-proj4-team5/korag-web.git
```

`korag-web` 은 바로 옆의 `../korag-law-finetune` 폴더에서 백엔드를 찾습니다. 백엔드 폴더 이름이 다르면 아래 3번의 `.env` 에 `BACKEND_DIR` 를 적습니다 (예: `BACKEND_DIR=../kant-proj4-team5`).

### 2. 백엔드 설정

`korag-law-finetune` 폴더에서 `.env.example` 을 `.env` 로 복사하고 값을 채웁니다. 학습 모델로 답하려면 아래가 필요합니다.

| 항목                                                                | 값                               |
| ------------------------------------------------------------------- | -------------------------------- |
| `HF_TOKEN`                                                          | 팀 호출 토큰(`teamNN-call`)      |
| `SFT_ENDPOINT_URL` · `SFT_MODEL_NAME`                               | `.env.example` 에 적힌 값 그대로 |
| `LANGFUSE_PUBLIC_KEY` · `LANGFUSE_SECRET_KEY` · `LANGFUSE_BASE_URL` | Langfuse 기록을 켤 때만          |

검색 지문은 백엔드의 `artifacts/processed/corpus.jsonl` 에서 찾습니다. 이 파일이 없으면 목업 데이터로 답하니, 백엔드 저장소의 데이터 안내대로 먼저 만들어 둡니다.

### 3. 화면 설정

`korag-web` 폴더에서 `.env.example` 을 `.env` 로 복사하고 모델 버전과 Langfuse 를 정합니다. 비워 두면 `mock` · Langfuse 꺼짐으로 뜹니다.

```ini
MODEL_VERSION=sft
LANGFUSE_ENABLED=1
```

### 4. 띄우기

```bash
docker compose up -d --build
docker compose ps        # api 가 healthy 가 되면 질문할 수 있습니다 (처음엔 토크나이저를 내려받느라 30초쯤 걸립니다)
```

<http://127.0.0.1:3100> 을 열고 왼쪽 아래 서버 상태가 "서버 정상"이면 준비가 끝난 것입니다. 답변 아래에 `sft · team05-sft · 5.5초` 처럼 모델 버전 · 모델명 · 처리 시간이 나옵니다.

| 명령                                           | 하는 일                                       |
| ---------------------------------------------- | --------------------------------------------- |
| `docker compose logs -f api`                   | 백엔드 로그 보기                              |
| `docker compose up -d --build api`             | `.env` 를 고친 뒤 백엔드만 다시 띄우기        |
| `docker compose stop` · `docker compose start` | 멈추기 · 다시 띄우기 (컨테이너는 남음)        |
| `docker compose down`                          | 컨테이너 지우기 (토크나이저 캐시 볼륨은 남음) |

3100 · 8100 포트를 다른 프로그램이 쓰고 있으면 `.env` 의 `WEB_PORT` · `API_PORT` 로 바꿉니다.

## 화면 로그

화면에서 난 경고와 오류를 `log-server` 가 받아 `logs/client-날짜.log` 에 저장합니다. 질문과 답변은 보내지 않습니다. 컨테이너를 지워도 남습니다.

```text
2026-11-09 15:17:06,312 WARN  [browser] 질문 요청이 실패했다 issue=407671 error=RequestError code=network cause="서버에 연결하지 못했습니다" ua="Mozilla/5.0 ..."
```

| 항목      | 내용                                                         |
| --------- | ------------------------------------------------------------ |
| `WARN`    | 요청 실패, 서버의 `status=error` 응답, 브라우저 저장 실패    |
| `ERROR`   | 화면을 그리다 난 오류, 아무도 잡지 않은 예외                 |
| `issue`   | 같은 오류에 붙는 같은 값. 검색해서 같은 오류를 모아 볼 때 씀 |
| `request` | 서버 오류 응답의 `request_id`. 백엔드 로그와 맞춰 볼 때 씀   |

파일이 10MB 를 넘으면 번호를 붙여 이어 쓰고, 날짜별 로그는 14일이 지나면 지웁니다.

## 화면 개발

[Node.js](https://nodejs.org/) 24 가 필요합니다. 백엔드를 `http://127.0.0.1:8000` 에 띄워 두면 개발 서버가 `/health` · `/query` 를 그쪽으로 넘깁니다.

```bash
npm ci
npm run dev          # http://localhost:5173
```

올리기 전에 `npm run lint` · `npm run format:check` · `npm run typecheck` · `npm run build` 를 돌립니다.

### API 타입 다시 만들기

백엔드 계약(`/health` · `/query`)이 바뀌면 백엔드를 띄우고 계약 파일과 타입을 다시 만듭니다.

```bash
npm run gen:api      # contracts/openapi.json 을 받아 src/api/generated/ 를 다시 만든다
npm run check:api    # 생성 파일이 contracts/openapi.json 과 같은지 확인
```

| 파일                                     | 역할                                                          |
| ---------------------------------------- | ------------------------------------------------------------- |
| `contracts/openapi.json`                 | 백엔드 API 계약 원본                                          |
| `scripts/gen-schemas.mjs`                | `openapi.json` 으로 `schemas.generated.ts` 를 만드는 스크립트 |
| `src/api/generated/openapi.d.ts`         | 서버 형식(snake_case) TS 타입. `openapi-typescript` 가 생성   |
| `src/api/generated/schemas.generated.ts` | 응답 검증 zod 스키마 · 화면 타입(camelCase) · 변환 함수       |
