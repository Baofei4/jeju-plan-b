// 제주 플랜B AI 중계 서버 (예시) — 아직 배포하지 않았고, 실행해 보지 않은 예시입니다.
//
// 하는 일
//   화면(docs/app/ai.js)이 보낸 요청을 받아, 고정 지시(prompts/system-prompt.md)와 함께 Claude API에 보내고,
//   {"reasons":[{"id","text"}]} 형식의 답을 돌려줍니다. API 키는 이 서버의 환경 변수에만 둡니다.
//
// 쓰는 방법 (Vercel 기준)
//   1. 이 파일을 Vercel 프로젝트의 api/reason.mjs 로 두고, prompts/system-prompt.md 도 함께 올립니다.
//   2. npm install @anthropic-ai/sdk
//   3. Vercel 환경 변수에 ANTHROPIC_API_KEY 를 넣습니다. (화면 코드나 config.js 에는 절대 넣지 않습니다)
//   4. ALLOWED_ORIGINS 에 화면 주소를 넣고, docs/app/config.js 의 endpoint 를 이 함수 주소로 바꿉니다.

import Anthropic from "@anthropic-ai/sdk";
import { readFileSync } from "node:fs";

// 화면이 열리는 주소만 받습니다
const ALLOWED_ORIGINS = ["https://baofei4.github.io", "http://127.0.0.1:8767"];
// 화면이 보낸 모델 값은 이 목록 안에서만 받아들입니다
const ALLOWED_MODELS = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"];
const ALLOWED_EFFORT = ["low", "medium", "high"];
const MAX_TOKENS_CAP = 16000;

// 고정 지시: 맨 위 설명 블록(<!-- ... -->)을 지우고 본문만 씁니다
const SYSTEM_PROMPT = readFileSync(new URL("../prompts/system-prompt.md", import.meta.url), "utf8")
  .replace(/^<!--[\s\S]*?-->\s*/, "");

// 답의 형식 (구조화된 출력으로 이 모양만 받습니다)
const REASONS_SCHEMA = {
  type: "object",
  properties: {
    reasons: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string" }, text: { type: "string" } },
        required: ["id", "text"],
        additionalProperties: false
      }
    }
  },
  required: ["reasons"],
  additionalProperties: false
};

const client = new Anthropic(); // ANTHROPIC_API_KEY 환경 변수를 읽습니다

// 요청 모양 검사: 우리 화면이 만드는 요청만 통과시킵니다
function checkRequest(r) {
  if (!r || r.task !== "recommend_reasons" || !["ko", "en"].includes(r.lang)) return false;
  if (!r.choice || !r.choice.origin || !r.choice.weather) return false;
  if (!Array.isArray(r.places) || r.places.length < 1 || r.places.length > 8) return false;
  return r.places.every(p => p && typeof p.id === "string" && typeof p.name === "string");
}

export default async function handler(req, res) {
  const origin = req.headers.origin || "";
  if (ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!ALLOWED_ORIGINS.includes(origin)) return res.status(403).json({ error: "origin not allowed" });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const request = body.request;
  if (!checkRequest(request)) return res.status(400).json({ error: "bad request" });

  const model = ALLOWED_MODELS.includes(body.model) ? body.model : "claude-opus-5-5";
  const effort = ALLOWED_EFFORT.includes(body.effort) ? body.effort : "low";
  const maxTokens = Math.min(Number(body.maxTokens) || MAX_TOKENS_CAP, MAX_TOKENS_CAP);

  try {
    const params = {
      model,
      max_tokens: maxTokens,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: JSON.stringify(request) }],
      output_config: { effort, format: { type: "json_schema", schema: REASONS_SCHEMA } }
    };
    // 안전 판단으로 거절되면 다른 모델로 다시 시도 (Haiku 에는 서버 쪽 대체가 없어 일반 호출)
    const response = model === "claude-haiku-5-5"
      ? await client.messages.create(params)
      : await client.beta.messages.create({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });

    if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") {
      return res.status(502).json({ error: response.stop_reason }); // 화면은 기본 문장을 씁니다
    }
    const block = response.content.find(b => b.type === "text");
    const data = block ? JSON.parse(block.text) : null;
    if (!data || !Array.isArray(data.reasons)) return res.status(502).json({ error: "bad answer" });
    return res.status(200).json({ reasons: data.reasons });
  } catch (e) {
    // 자세한 오류는 서버 로그에만 남기고, 화면에는 실패만 알립니다 (화면은 기본 문장을 씁니다)
    console.error(e);
    return res.status(502).json({ error: "ai unavailable" });
  }
}
