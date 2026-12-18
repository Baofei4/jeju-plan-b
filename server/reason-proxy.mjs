// 제주 플랜B AI 중계 서버 (예시) — 아직 배포하지 않았고, 실행해 보지 않은 예시입니다.
//
// 하는 일
//   화면(docs/app/ai.js)이 보낸 요청을 받아, 고정 지시(prompts/system-prompt.md)와 함께 Claude API에 보내고,
//   요청의 task 에 맞는 형식의 답을 돌려줍니다. API 키는 이 서버의 환경 변수에만 둡니다.
//   - recommend_reasons (결과 카드 추천 이유): {"reasons":[{"id","text"}]}
//   - half_day_plan (반나절 일정): {"summary","stops":[{"id","stay","text"}]}
//   - chat (대화창): {"reply","actions":[{"type","id","value","ids"}]}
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

// 반나절 일정 답의 형식
const PLAN_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string" },
    stops: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string" }, stay: { type: "integer" }, text: { type: "string" } },
        required: ["id", "stay", "text"],
        additionalProperties: false
      }
    }
  },
  required: ["summary", "stops"],
  additionalProperties: false
};
// 대화창 답의 형식 (동작은 화면이 한 번 더 검사합니다)
const CHAT_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    actions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["show", "add", "remove", "mode", "start", "hours", "plan", "origin", "weather", "companion", "suggest"] },
          id: { type: "string" }, value: { type: "string" },
          ids: { type: "array", items: { type: "string" } }
        },
        required: ["type", "id", "value", "ids"],
        additionalProperties: false
      }
    }
  },
  required: ["reply", "actions"],
  additionalProperties: false
};
// 일마다 받을 장소 수와 답의 형식
const TASKS = {
  chat: { min: 0, max: 8, schema: CHAT_SCHEMA, ok: d => typeof d.reply === "string", pick: d => ({ reply: d.reply, actions: d.actions }) },
  recommend_reasons: { min: 1, max: 8, schema: REASONS_SCHEMA, ok: d => Array.isArray(d.reasons), pick: d => ({ reasons: d.reasons }) },
  half_day_plan: { min: 2, max: 4, schema: PLAN_SCHEMA, ok: d => Array.isArray(d.stops), pick: d => ({ summary: d.summary, stops: d.stops }) }
};

const client = new Anthropic(); // ANTHROPIC_API_KEY 환경 변수를 읽습니다

// 요청 모양 검사: 우리 화면이 만드는 요청만 통과시킵니다
function checkRequest(r) {
  const task = r && TASKS[r.task];
  if (!task || !["ko", "en"].includes(r.lang)) return false;
  // 대화의 조건 모으기(screen: setup)는 아직 조건이 없어서 choice 대신 options 를 받습니다
  if (r.task === "chat" && r.screen === "setup") {
    if (!r.options || !Array.isArray(r.options.origins) || r.options.origins.length > 80) return false;
  } else if (!r.choice || !r.choice.origin || !r.choice.weather) return false;
  if (!Array.isArray(r.places) || r.places.length < task.min || r.places.length > task.max) return false;
  if (r.task === "half_day_plan" && (!r.window || !r.travel || !r.draft)) return false;
  // 대화: 질문은 한 줄 300자까지, 앞선 대화는 6개까지만 받습니다 (비용과 남용을 막기 위해)
  if (r.task === "chat" && (typeof r.message !== "string" || !r.message.trim() || r.message.length > 300
    || !Array.isArray(r.history) || r.history.length > 6)) return false;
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

  const task = TASKS[request.task];
  const model = ALLOWED_MODELS.includes(body.model) ? body.model : "claude-opus-5-5";
  const effort = ALLOWED_EFFORT.includes(body.effort) ? body.effort : "low";
  const maxTokens = Math.min(Number(body.maxTokens) || MAX_TOKENS_CAP, MAX_TOKENS_CAP);

  try {
    const params = {
      model,
      max_tokens: maxTokens,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: JSON.stringify(request) }],
      output_config: { effort, format: { type: "json_schema", schema: task.schema } }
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
    if (!data || !task.ok(data)) return res.status(502).json({ error: "bad answer" });
    return res.status(200).json(task.pick(data)); // 화면(ai.js)이 한 번 더 검사합니다
  } catch (e) {
    // 자세한 오류는 서버 로그에만 남기고, 화면에는 실패만 알립니다 (화면은 기본 문장을 씁니다)
    console.error(e);
    return res.status(502).json({ error: "ai unavailable" });
  }
}
