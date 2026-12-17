// 제주 플랜B AI 연결 (화면 쪽)
// - 설정은 config.js(window.PLANB_AI_CONFIG) 한 곳에서 읽습니다.
// - 화면(mobile.html)이 만든 요청을 중계 서버로 보내고, 받은 답을 검사해 돌려줍니다.
// - 연결 안 함, 시간 초과, 오류, 형식이 틀린 답이면 null 을 돌려주고, 화면은 기본 문장을 그대로 둡니다.
// - API 키는 다루지 않습니다. 키는 중계 서버에만 있습니다.
(() => {
  const DEFAULTS = {
    enabled: false, endpoint: "", timeoutMs: 8000, features: { reasons: true },
    model: "claude-opus-5-5", effort: "low", maxTokens: 16000, promptVersion: "", debug: false
  };
  // 한 장소 문장의 최대 길이 (프롬프트는 한국어 45자·영어 90자를 요구하고, 여기서는 넉넉히 받습니다)
  const MAX_LEN = { ko: 80, en: 160 };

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

  const cache = new Map();   // 같은 조건(언어·출발점·날씨·동행)은 한 번만 묻습니다
  const keyOf = req => [req.lang, req.choice.origin.id || req.choice.origin.region, req.choice.weather.key,
    req.choice.companion ? req.choice.companion.key : "-", req.places.map(p => p.id).join(",")].join("|");

  // 답 검사: {"reasons":[{"id","text"}]} 형식이어야 하고, 요청한 장소 id만 받습니다.
  // 돌려주는 값: { id: 문장 } (빈 문장·너무 긴 문장·모르는 id는 빼서, 그 카드는 기본 문장을 씁니다)
  function validate(req, data) {
    if (!data || typeof data !== "object") return null;
    // 중계 서버가 Claude 응답을 그대로 넘겨준 경우도 받아 줍니다 (content 안의 text 를 JSON 으로 읽기)
    if (!Array.isArray(data.reasons) && Array.isArray(data.content)) {
      const block = data.content.find(b => b && b.type === "text" && typeof b.text === "string");
      try { data = block ? JSON.parse(block.text) : null; } catch (e) { data = null; }
      if (!data) return null;
    }
    if (!Array.isArray(data.reasons)) return null;
    const want = new Set(req.places.map(p => p.id));
    const max = MAX_LEN[req.lang] || MAX_LEN.ko;
    const out = {};
    for (const r of data.reasons) {
      if (!r || !want.has(r.id) || typeof r.text !== "string") continue;
      const text = r.text.replace(/\s+/g, " ").trim().replace(/^["'“”]+|["'“”]+$/g, "");
      if (text && text.length <= max) out[r.id] = text;
    }
    return Object.keys(out).length ? out : null;
  }

  // 추천 이유 요청. 성공하면 { id: 문장 }, 아니면 null
  async function reasons(req) {
    if (!isOn("reasons")) { log("연결 안 함: 기본 문장을 보여 줍니다"); return null; }
    const key = keyOf(req);
    if (cache.has(key)) return cache.get(key);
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
      const ok = validate(req, data);
      if (!ok) throw new Error("답의 형식이 맞지 않음");
      cache.set(key, ok);
      return ok;
    } catch (e) {
      log("AI를 쓰지 못해 기본 문장을 보여 줍니다:", e.name === "AbortError" ? "시간 초과" : e.message);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  window.PlanBAI = { isOn, reasons, validate, config: cfg };
})();
