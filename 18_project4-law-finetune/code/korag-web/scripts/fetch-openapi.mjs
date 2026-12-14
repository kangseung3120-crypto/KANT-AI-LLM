/* global fetch, console -- Node 18+ 전역 */
// 실행 중인 서비스(FastAPI)의 openapi.json 을 contracts/openapi.json 으로 받는다.
//
//   node scripts/fetch-openapi.mjs                 http://127.0.0.1:8000/openapi.json
//   API_URL=http://127.0.0.1:9000 node scripts/fetch-openapi.mjs
//
// 서버: 백엔드 저장소(korag-law-finetune) 루트에서 `uv run uvicorn app.api:create_app --factory --reload`

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import process from "node:process";

const ROOT = resolve(import.meta.dirname, "..");
const OUT_PATH = resolve(ROOT, "contracts/openapi.json");
const API_URL = (process.env.API_URL ?? "http://127.0.0.1:8000").replace(/\/+$/, "");

const res = await fetch(`${API_URL}/openapi.json`).catch((e) => {
  console.error(`서버에 연결하지 못했습니다 (${API_URL}). 서비스를 먼저 띄우세요.`);
  throw e;
});
if (!res.ok) {
  throw new Error(`openapi.json 을 받지 못했습니다: HTTP ${res.status}`);
}
const spec = await res.json();
mkdirSync(dirname(OUT_PATH), { recursive: true });
writeFileSync(OUT_PATH, `${JSON.stringify(spec, null, 2)}\n`, "utf-8");
console.log(`contracts/openapi.json 을 받았습니다 (${Object.keys(spec.paths ?? {}).join(", ")})`);
