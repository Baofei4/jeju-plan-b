// 제주 플랜B AI 연결 (화면 쪽)
// - 설정은 config.js(window.PLANB_AI_CONFIG) 한 곳에서 읽습니다.
// - 화면(mobile.html)이 만든 요청을 중계 서버로 보내고, 받은 답을 검사해 돌려줍니다.
// - 자리 세 곳: 추천 이유(reasons, 결과 카드), 반나절 일정(plan, 일정 화면), 대화창(chat). 요청의 task 로 구분합니다.
// - 연결 안 함, 시간 초과, 오류, 형식이 틀린 답이면 null 을 돌려주고, 화면은 기본 문장을 그대로 둡니다.
// - API 키는 다루지 않습니다. 키는 중계 서버에만 있습니다.
(() => {
  const DEFAULTS = {
    enabled: false, endpoint: "", timeoutMs: 8000, features: { reasons: true, plan: true, chat: true },
    model: "claude-opus-5-5", effort: "low", maxTokens: 16000, promptVersion: "", debug: false
  };
  // 한 장소 문장의 최대 길이 (프롬프트는 한국어 45자·영어 90자를 요구하고, 여기서는 넉넉히 받습니다)
  const MAX_LEN = { ko: 80, en: 160 };
  // 일정 한 줄 요약의 최대 길이 (프롬프트는 한국어 40자·영어 80자)
  const MAX_SUM = { ko: 70, en: 140 };

  const cfg = () => {
    const c = Object.assign({}, DEFAULTS, window.PLANB_AI_CONFIG || {});
    c.features = Object.assign({}, DEFAULTS.features, c.features || {});
    return c;
  };
  const log = (...a) => { if (cfg().debug) console.info("[제주 플랜B AI]", ...a); };

  // 이 자리(feature)에 AI가 연결되어 있는지
  const isOn = feature => {
    const c = cfg();
    return !!(c.enabled && typeof c.endpoint === "string" && /^https?:\/\//.test(c.endpoint) && c.features[feature]);
  };

  const cache = new Map();   // 같은 조건(일·언어·출발점·날씨·동행·장소, 일정이면 시간·이동 방법)은 한 번만 묻습니다
  const keyOf = req => [req.task, req.lang, req.choice.origin.id || req.choice.origin.region, req.choice.weather.key,
    req.choice.companion ? req.choice.companion.key : "-", req.places.map(p => p.id).join(","),
    req.window ? req.window.start + "+" + req.window.minutes : "", req.mode || ""].join("|");
  const clean = s => typeof s === "string" ? s.replace(/\s+/g, " ").trim().replace(/^["'“”]+|["'“”]+$/g, "") : "";
  // 중계 서버가 Claude 응답을 그대로 넘겨준 경우도 받아 줍니다 (content 안의 text 를 JSON 으로 읽기)
  function unwrap(data, field) {
    if (!data || typeof data !== "object") return null;
    if (!Array.isArray(data[field]) && Array.isArray(data.content)) {
      const block = data.content.find(b => b && b.type === "text" && typeof b.text === "string");
      try { return block ? JSON.parse(block.text) : null; } catch (e) { return null; }
    }
    return data;
  }

  // 답 검사: {"reasons":[{"id","text"}]} 형식이어야 하고, 요청한 장소 id만 받습니다.
  // 돌려주는 값: { id: 문장 } (빈 문장·너무 긴 문장·모르는 id는 빼서, 그 카드는 기본 문장을 씁니다)
  function validate(req, data) {
    data = unwrap(data, "reasons");
    if (!data || !Array.isArray(data.reasons)) return null;
    const want = new Set(req.places.map(p => p.id));
    const max = MAX_LEN[req.lang] || MAX_LEN.ko;
    const out = {};
    for (const r of data.reasons) {
      if (!r || !want.has(r.id) || typeof r.text !== "string") continue;
      const text = clean(r.text);
      if (text && text.length <= max) out[r.id] = text;
    }
    return Object.keys(out).length ? out : null;
  }

  // 일정 답 검사: {"summary","stops":[{"id","stay","text"}]}
  // - stops 는 요청한 장소를 빠짐없이 한 번씩 담아야 합니다 (빠지거나 더하거나 겹치면 답 전체를 버리고 규칙 일정을 씀)
  // - stay 는 10분 단위로 반올림해 30~150분 안으로 맞추고, 숫자가 아니면 규칙 일정의 값을 씁니다
  // - 너무 긴 글은 빈 글로 바꿔, 그 곳은 화면의 기본 글(장소 소개)을 씁니다
  // 돌려주는 값: { summary, stops: [{ id, stay, text }] } (가는 순서)
  function validatePlan(req, data) {
    data = unwrap(data, "stops");
    if (!data || !Array.isArray(data.stops)) return null;
    const want = req.places.map(p => p.id);
    const ids = data.stops.map(s => s && s.id);
    if (ids.length !== want.length || new Set(ids).size !== ids.length || !ids.every(id => want.includes(id))) return null;
    const draft = Object.fromEntries(((req.draft && req.draft.stops) || []).map(s => [s.id, s.stay]));
    const max = MAX_LEN[req.lang] || MAX_LEN.ko;
    const stops = data.stops.map(s => {
      const n = Number(s.stay);
      const stay = Number.isFinite(n) ? Math.min(150, Math.max(30, Math.round(n / 10) * 10)) : (draft[s.id] || 60);
      const text = clean(s.text);
      return { id: s.id, stay, text: text.length <= max ? text : "" };
    });
    const summary = clean(data.summary);
    return { summary: summary.length <= (MAX_SUM[req.lang] || MAX_SUM.ko) ? summary : "", stops };
  }

  // 대화 답 검사: {"reply","actions":[{"type","id","value","ids"}]}
  // - 조건 모으기(setup)에서는 origin·weather·companion·suggest 동작을, 요청의 options 에 있는 값만 받습니다
  // - reply 가 비었거나 너무 길면 답 전체를 버립니다 (화면은 규칙으로 답함)
  // - 동작은 정해진 종류만, 장소 id 는 요청의 places 에 있는 것만, 값은 허용 목록 안에서만 받습니다
  const MAX_REPLY = { ko: 300, en: 600 };
  const ACT_VALUES = { mode: ["car", "bus"], start: ["now", "10", "14"], hours: ["3", "4", "5"] };
  function validateChat(req, data) {
    data = unwrap(data, "actions");
    if (!data) return null;
    const reply = clean(data.reply);
    if (!reply || reply.length > (MAX_REPLY[req.lang] || MAX_REPLY.ko)) return null;
    const known = new Set(req.places.map(p => p.id));
    const actions = [];
    for (const a of Array.isArray(data.actions) ? data.actions : []) {
      if (!a || typeof a.type !== "string") continue;
      const v = a.value == null ? "" : String(a.value);
      const opt = req.options || null;   // 조건 모으기(screen: setup)일 때만 있음
      if (a.type === "origin" || a.type === "weather" || a.type === "companion") {
        const ok = opt && (a.type === "origin" ? opt.origins.some(o => o.id === v)
          : a.type === "weather" ? opt.weathers.some(w => w.key === v) : (v === "" || opt.companions.some(c => c.key === v)));
        if (ok) actions.push({ type: a.type, value: v });
      } else if (a.type === "suggest") {
        const ids = opt ? (Array.isArray(a.ids) ? a.ids : []).filter(id => opt.origins.some(o => o.id === id)).slice(0, 6) : [];
        if (ids.length) actions.push({ type: "suggest", ids });
      } else if (a.type === "show") {
        const ids = (Array.isArray(a.ids) ? a.ids : [a.id]).filter(id => known.has(id));
        if (ids.length) actions.push({ type: "show", ids });
      } else if (a.type === "add" || a.type === "remove") {
        if (known.has(a.id)) actions.push({ type: a.type, id: a.id });
      } else if (ACT_VALUES[a.type]) {
        if (ACT_VALUES[a.type].includes(v)) actions.push({ type: a.type, value: v });
      } else if (a.type === "plan") actions.push({ type: "plan" });
      if (actions.length >= 4) break;
    }
    return { reply, actions };
  }

  // 중계 서버에 묻기. 검사를 통과한 답이면 그 값을, 아니면 null
  // 대화(chat)는 질문마다 달라서 기억해 두지 않습니다
  const inflight = new Map();   // 같은 요청의 답을 기다리는 중이면 새로 보내지 않고 같은 답을 기다려요 (크레딧 낭비 방지)
  async function ask(feature, req, check) {
    if (!isOn(feature)) { log(feature, "연결 안 함: 기본 화면을 보여 줍니다"); return null; }
    const key = feature === "chat" ? null : keyOf(req);
    if (key && cache.has(key)) return cache.get(key);
    if (key && inflight.has(key)) return inflight.get(key);
    const p = send(feature, req, check, key);
    if (key) { inflight.set(key, p); p.finally(() => inflight.delete(key)); }
    return p;
  }
  async function send(feature, req, check, key) {
    const c = cfg();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), c.timeoutMs);
    try {
      const body = { request: req, model: c.model, effort: c.effort, maxTokens: c.maxTokens, promptVersion: c.promptVersion };
      log("요청", body);
      const res = await fetch(c.endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body), signal: ctrl.signal
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      log("답", data);
      const ok = check(req, data);
      if (!ok) throw new Error("답의 형식이 맞지 않음");
      if (key) cache.set(key, ok);
      return ok;
    } catch (e) {
      log(feature, "AI를 쓰지 못해 기본 화면을 보여 줍니다:", e.name === "AbortError" ? "시간 초과" : e.message);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  // 추천 이유: 성공하면 { id: 문장 }, 아니면 null
  const reasons = req => ask("reasons", req, validate);
  // 반나절 일정: 성공하면 { summary, stops }, 아니면 null
  const plan = req => ask("plan", req, validatePlan);

  // 대화창: 성공하면 { reply, actions }, 아니면 null
  const chat = req => ask("chat", req, validateChat);

  window.PlanBAI = { isOn, reasons, plan, chat, validate, validatePlan, validateChat, config: cfg };
})();
