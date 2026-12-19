// 제주 플랜B 가입·로그인·내 기록 서버 (Vercel 함수)
//
// 내 컴퓨터용 server/local-test/app-server.ps1 과 같은 API를 Vercel에서 제공합니다.
//   GET  /api/health          저장소가 연결되어 있으면 { ok: true }
//   POST /api/signup, /api/login, /api/logout     GET /api/me
//   GET/POST /api/records     GET/PUT/DELETE /api/records/{id}
// docs/vercel.json 이 /api/... 요청을 모두 이 파일로 보냅니다(?path=...).
//
// 저장소: Vercel에서 연결한 Upstash Redis. 주소와 토큰은 Vercel 환경 변수에만 있고, 이 파일에는 없습니다.
//   user:{아이디}     가입자 (비밀번호는 PBKDF2-SHA256 해시와 salt만)
//   sess:{토큰 해시}  로그인 상태 (12시간 뒤 자동으로 사라짐. 토큰 원본은 저장하지 않음)
//   recs:{사용자 id}  그 사람의 추천 기록 (기록 id → 기록 JSON)
//   fail:{아이디}     비밀번호 틀린 횟수 (5번 틀리면 1분 쉬기)
const crypto = require("node:crypto");
const { promisify } = require("node:util");
const pbkdf2 = promisify(crypto.pbkdf2);

const ITER = 100000;            // 해시 반복 횟수
const SESSION_SEC = 12 * 3600;  // 로그인 유지 시간
const MAX_RECORDS = 100;        // 한 사람당 보관하는 기록 수 (넘으면 가장 오래된 것부터 지움)
const MAX_BODY = 32768;
const WEATHERS = ["비", "강풍", "안개", "폭염", "폭설", "황사", "태풍"];
const COMPANIONS = ["", "혼자", "커플", "아이", "부모님", "단체"];

const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(...cmd) {
  const r = await fetch(REDIS_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error("store " + r.status + " " + (j.error || ""));
  return j.result;
}

const hex = n => crypto.randomBytes(n).toString("hex");
const sha256 = s => crypto.createHash("sha256").update(s).digest("hex");
const hashPw = async (pw, salt, iter) => pbkdf2(pw, salt, iter, 32, "sha256");
const DUMMY_SALT = crypto.randomBytes(16);
const nowIso = () => new Date(Date.now() + 9 * 3600e3).toISOString().replace(/\.\d+Z$/, "+09:00");   // 한국 시간

// 기록 검사: 정해진 모양과 값만 받아요 (내 컴퓨터 서버와 같은 규칙)
function cleanRecord(b) {
  if (!b || typeof b !== "object") return null;
  const s = (v, max) => (typeof v === "string" && v.length <= max ? v : null);
  const lang = s(b.lang, 2); if (!["ko", "en"].includes(lang)) return null;
  const mode = s(b.mode, 3); if (!["car", "bus"].includes(mode)) return null;
  const weather = s(b.weather, 4); if (!WEATHERS.includes(weather)) return null;
  const companion = b.companion == null ? "" : s(b.companion, 4); if (!COMPANIONS.includes(companion)) return null;
  const oid = s(b.origin && b.origin.id, 4); if (!/^(o\d{1,3}|here)$/.test(oid || "")) return null;
  let oname;
  if (oid === "here") oname = "지금 위치";   // 지금 위치의 좌표는 받지도 저장하지도 않아요
  else { oname = s(b.origin.name, 60); if (!oname) return null; }
  if (!Array.isArray(b.picks) || b.picks.length < 1 || b.picks.length > 8) return null;
  const picks = [];
  for (const p of b.picks) {
    const id = s(p && p.id, 4), name = s(p && p.name, 60), min = p && p.min;
    if (!/^p\d{1,3}$/.test(id || "") || !name || !Number.isInteger(min) || min < 0 || min > 600) return null;
    picks.push({ id, name, min });
  }
  let plan = null;
  if (b.plan != null) {
    if (!Array.isArray(b.plan) || b.plan.length > 4) return null;
    for (const id of b.plan) if (typeof id !== "string" || !/^p\d{1,3}$/.test(id)) return null;
    if (b.plan.length >= 2) plan = [...new Set(b.plan)];
  }
  return { lang, mode, origin: { id: oid, name: oname }, weather, companion, picks, plan };
}
const summary = r => ({ id: r.id, createdAt: r.createdAt, updatedAt: r.updatedAt, origin: r.origin, weather: r.weather, companion: r.companion,
  mode: r.mode, count: r.picks.length, planCount: r.plan ? r.plan.length : 0 });

async function allRecords(uid) {
  const flat = (await redis("HGETALL", "recs:" + uid)) || [];
  const out = [];
  for (let i = 1; i < flat.length; i += 2) { try { out.push(JSON.parse(flat[i])); } catch (e) {} }
  return out.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));   // 최신순
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const send = (code, obj) => res.status(code).json(obj);
  const err = (code, e) => send(code, { ok: false, error: e });
  const path = "/" + String((req.query && req.query.path) || "").replace(/^\/+/, "");
  const method = req.method;
  try {
    if (path === "/health" && method === "GET") return send(200, { ok: !!(REDIS_URL && REDIS_TOKEN) });
    if (!REDIS_URL || !REDIS_TOKEN) return err(503, "no_store");
    if (method !== "GET" && method !== "DELETE" && !String(req.headers["content-type"] || "").startsWith("application/json")) return err(415, "json_only");
    let body = null;
    if (method === "POST" || method === "PUT") {
      try { body = req.body; } catch (e) { return err(400, "bad_json"); }
      if (body && JSON.stringify(body).length > MAX_BODY) return err(413, "too_big");
    }

    // ---------- 가입·로그인 ----------
    if ((path === "/signup" || path === "/login") && method === "POST") {
      const un = body && typeof body.username === "string" ? body.username : "";
      const pw = body && typeof body.password === "string" ? body.password : "";
      if (!/^[a-z0-9_]{4,20}$/.test(un)) return err(400, "bad_username");
      if (pw.length < 8 || pw.length > 64) return err(400, "bad_password");

      if (path === "/signup") {
        const salt = crypto.randomBytes(16);
        const user = { id: "u_" + hex(6), username: un, passwordHash: (await hashPw(pw, salt, ITER)).toString("base64"),
          salt: salt.toString("base64"), iterations: ITER, createdAt: nowIso() };
        const ok = await redis("SET", "user:" + un, JSON.stringify(user), "NX");   // 같은 아이디가 있으면 저장하지 않아요
        if (ok !== "OK") return err(409, "taken");
        return send(200, { ok: true, token: await newSession(user), username: un });
      }

      if (Number((await redis("GET", "fail:" + un)) || 0) >= 5) return err(429, "locked");
      const raw = await redis("GET", "user:" + un);
      const user = raw ? JSON.parse(raw) : null;
      let good = false;
      if (user) {
        const h = await hashPw(pw, Buffer.from(user.salt, "base64"), user.iterations);
        const want = Buffer.from(user.passwordHash, "base64");
        good = h.length === want.length && crypto.timingSafeEqual(h, want);
      } else await hashPw(pw, DUMMY_SALT, ITER);   // 없는 아이디도 같은 시간이 걸리게
      if (!good) {
        await redis("INCR", "fail:" + un); await redis("EXPIRE", "fail:" + un, 60);
        return err(401, "wrong");   // 아이디가 없는지 비밀번호가 틀렸는지는 알려 주지 않아요
      }
      await redis("DEL", "fail:" + un);
      return send(200, { ok: true, token: await newSession(user), username: un });
    }

    // ---------- 여기부터는 로그인해야 해요 ----------
    const auth = String(req.headers.authorization || "");
    const tok = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    const sraw = tok ? await redis("GET", "sess:" + sha256(tok)) : null;
    if (!sraw) return err(401, "login");
    const sess = JSON.parse(sraw), uid = sess.uid;

    if (path === "/logout" && method === "POST") { await redis("DEL", "sess:" + sha256(tok)); return send(200, { ok: true }); }
    if (path === "/me" && method === "GET") return send(200, { ok: true, username: sess.un });

    if (path === "/records") {
      if (method === "GET") return send(200, { ok: true, records: (await allRecords(uid)).map(summary) });
      if (method === "POST") {
        const c = cleanRecord(body); if (!c) return err(400, "bad_record");
        const now = nowIso(), r = { id: "r_" + hex(6), createdAt: now, updatedAt: now, ...c };
        await redis("HSET", "recs:" + uid, r.id, JSON.stringify(r));
        if (Number(await redis("HLEN", "recs:" + uid)) > MAX_RECORDS) {
          const old = (await allRecords(uid)).slice(MAX_RECORDS).map(x => x.id);
          if (old.length) await redis("HDEL", "recs:" + uid, ...old);
        }
        return send(200, { ok: true, id: r.id });
      }
      return err(405, "method");
    }

    const m = path.match(/^\/records\/(r_[0-9a-f]{12})$/);
    if (m) {
      const raw = await redis("HGET", "recs:" + uid, m[1]);
      if (!raw) return err(404, "not_found");   // 다른 사람의 기록도 자기 목록(recs:{내 id})에 없으니 '없음'
      const r = JSON.parse(raw);
      if (method === "GET") return send(200, { ok: true, record: r });
      if (method === "PUT") {
        const c = cleanRecord(body); if (!c) return err(400, "bad_record");
        const n = { id: r.id, createdAt: r.createdAt, updatedAt: nowIso(), ...c };
        await redis("HSET", "recs:" + uid, r.id, JSON.stringify(n));
        return send(200, { ok: true, id: r.id });
      }
      if (method === "DELETE") { await redis("HDEL", "recs:" + uid, r.id); return send(200, { ok: true }); }
      return err(405, "method");
    }
    return err(404, "no_api");
  } catch (e) {
    console.error("api error:", e.message);   // 비밀번호·토큰은 남기지 않아요
    return err(500, "server");
  }
};

async function newSession(user) {
  const tok = crypto.randomBytes(32).toString("base64url");
  await redis("SET", "sess:" + sha256(tok), JSON.stringify({ uid: user.id, un: user.username }), "EX", SESSION_SEC);
  return tok;
}
