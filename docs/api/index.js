// 제주 플랜B 가입·로그인·내 기록 서버 (Vercel 함수)
//
// 내 컴퓨터용 server/local-test/app-server.ps1 과 같은 API를 Vercel에서 제공합니다.
//   GET  /api/health          저장소(Supabase 표)에 닿으면 { ok: true }
//   POST /api/signup, /api/login, /api/logout     GET /api/me
//   GET/POST /api/records     GET/PUT/DELETE /api/records/{id}
// docs/vercel.json 이 /api/... 요청을 모두 이 파일로 보냅니다(?path=...).
//
// 저장소: Vercel에서 연결한 Supabase(Postgres). 표는 server/supabase-setup.sql 로 한 번 만듭니다.
//   planb_users        가입자 (비밀번호는 PBKDF2-SHA256 해시와 salt만)
//   planb_sessions     로그인 상태 (토큰 원본은 저장하지 않고 해시만, 12시간 뒤 만료)
//   planb_records      추천 기록 (user_id 로 주인을 구분)
//   planb_login_fails  비밀번호 틀린 횟수 (5번 틀리면 1분 쉬기)
// 주소와 키(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)는 Vercel 환경 변수에만 있고, 이 파일에는 없습니다.
// 이 키는 모든 표를 다룰 수 있으므로 서버(이 함수)에서만 쓰고, 화면 코드로 보내지 않습니다.
const crypto = require("node:crypto");
const { promisify } = require("node:util");
const pbkdf2 = promisify(crypto.pbkdf2);

const ITER = 100000;            // 해시 반복 횟수
const SESSION_SEC = 12 * 3600;  // 로그인 유지 시간
const MAX_RECORDS = 100;        // 한 사람당 보관하는 기록 수 (넘으면 가장 오래된 것부터 지움)
const MAX_BODY = 32768;
const WEATHERS = ["비", "강풍", "안개", "폭염", "폭설", "황사", "태풍"];
const COMPANIONS = ["", "혼자", "커플", "아이", "부모님", "단체"];

const SB_URL = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "";

// Supabase 표 읽고 쓰기 (PostgREST)
async function db(method, table, query = "", body, prefer) {
  const headers = { apikey: SB_KEY, "Content-Type": "application/json" };
  if (SB_KEY.startsWith("eyJ")) headers.Authorization = "Bearer " + SB_KEY;   // 예전 형식(JWT) 키일 때만
  if (prefer) headers.Prefer = prefer;
  const r = await fetch(`${SB_URL}/rest/v1/${table}${query ? "?" + query : ""}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) {}
  return { status: r.status, ok: r.ok, data };
}
async function must(p) { const r = await p; if (!r.ok) throw new Error("db " + r.status + " " + JSON.stringify(r.data).slice(0, 200)); return r.data; }

const hex = n => crypto.randomBytes(n).toString("hex");
const sha256 = s => crypto.createHash("sha256").update(s).digest("hex");
const hashPw = async (pw, salt, iter) => pbkdf2(pw, salt, iter, 32, "sha256");
const DUMMY_SALT = crypto.randomBytes(16);
const kst = d => new Date(new Date(d).getTime() + 9 * 3600e3).toISOString().replace(/\.\d+Z$/, "+09:00");   // 한국 시간
const nowIso = () => kst(Date.now());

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
const fromRow = row => ({ id: row.id, createdAt: kst(row.created_at), updatedAt: kst(row.updated_at), ...row.data });
const summary = r => ({ id: r.id, createdAt: r.createdAt, updatedAt: r.updatedAt, origin: r.origin, weather: r.weather, companion: r.companion,
  mode: r.mode, count: r.picks.length, planCount: r.plan ? r.plan.length : 0 });

async function newSession(user) {
  const tok = crypto.randomBytes(32).toString("base64url");
  await must(db("POST", "planb_sessions", "", { token_hash: sha256(tok), user_id: user.id, expires_at: new Date(Date.now() + SESSION_SEC * 1000).toISOString() }, "return=minimal"));
  await db("DELETE", "planb_sessions", "expires_at=lt." + encodeURIComponent(new Date().toISOString()));   // 끝난 로그인 정리
  return tok;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const send = (code, obj) => res.status(code).json(obj);
  const err = (code, e) => send(code, { ok: false, error: e });
  const path = "/" + String((req.query && req.query.path) || "").replace(/^\/+/, "");
  const method = req.method;
  try {
    if (!SB_URL || !SB_KEY) return path === "/health" ? send(200, { ok: false, error: "no_store" }) : err(503, "no_store");
    if (path === "/health" && method === "GET") {
      const r = await db("GET", "planb_users", "select=id&limit=1");
      return send(200, r.ok ? { ok: true } : { ok: false, error: "no_table" });   // 표를 아직 안 만들었으면 no_table
    }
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
        const user = { id: "u_" + hex(6), username: un, password_hash: (await hashPw(pw, salt, ITER)).toString("base64"),
          salt: salt.toString("base64"), iterations: ITER, created_at: new Date().toISOString() };
        const r = await db("POST", "planb_users", "", user, "return=minimal");
        if (r.status === 409) return err(409, "taken");   // 같은 아이디가 이미 있어요 (username 은 unique)
        if (!r.ok) throw new Error("db " + r.status);
        return send(200, { ok: true, token: await newSession(user), username: un });
      }

      const now = Date.now();
      const f = (await must(db("GET", "planb_login_fails", "select=count,until&username=eq." + un)))[0];
      const fresh = f && f.until && new Date(f.until).getTime() > now;
      if (fresh && f.count >= 5) return err(429, "locked");
      const user = (await must(db("GET", "planb_users", "select=id,username,password_hash,salt,iterations&username=eq." + un)))[0];
      let good = false;
      if (user) {
        const h = await hashPw(pw, Buffer.from(user.salt, "base64"), user.iterations);
        const want = Buffer.from(user.password_hash, "base64");
        good = h.length === want.length && crypto.timingSafeEqual(h, want);
      } else await hashPw(pw, DUMMY_SALT, ITER);   // 없는 아이디도 같은 시간이 걸리게
      if (!good) {
        await must(db("POST", "planb_login_fails", "on_conflict=username",
          { username: un, count: (fresh ? f.count : 0) + 1, until: new Date(now + 60e3).toISOString() }, "resolution=merge-duplicates,return=minimal"));
        return err(401, "wrong");   // 아이디가 없는지 비밀번호가 틀렸는지는 알려 주지 않아요
      }
      if (f) await db("DELETE", "planb_login_fails", "username=eq." + un);
      return send(200, { ok: true, token: await newSession(user), username: un });
    }

    // ---------- 여기부터는 로그인해야 해요 ----------
    const auth = String(req.headers.authorization || "");
    const tok = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!/^[A-Za-z0-9_-]{20,100}$/.test(tok)) return err(401, "login");
    const th = sha256(tok);
    const sess = (await must(db("GET", "planb_sessions", `select=user_id&token_hash=eq.${th}&expires_at=gt.${encodeURIComponent(new Date().toISOString())}`)))[0];
    if (!sess) return err(401, "login");
    const uid = sess.user_id, mine = `user_id=eq.${uid}`;

    if (path === "/logout" && method === "POST") { await must(db("DELETE", "planb_sessions", "token_hash=eq." + th)); return send(200, { ok: true }); }
    if (path === "/me" && method === "GET") {
      const u = (await must(db("GET", "planb_users", "select=username&id=eq." + uid)))[0];
      return u ? send(200, { ok: true, username: u.username }) : err(401, "login");
    }

    if (path === "/records") {
      if (method === "GET") {
        const rows = await must(db("GET", "planb_records", `select=id,created_at,updated_at,data&${mine}&order=created_at.desc`));
        return send(200, { ok: true, records: rows.map(fromRow).map(summary) });
      }
      if (method === "POST") {
        const c = cleanRecord(body); if (!c) return err(400, "bad_record");
        const now = new Date().toISOString(), id = "r_" + hex(6);
        await must(db("POST", "planb_records", "", { id, user_id: uid, created_at: now, updated_at: now, data: c }, "return=minimal"));
        const old = await must(db("GET", "planb_records", `select=id&${mine}&order=created_at.desc&offset=${MAX_RECORDS}`));
        if (old.length) await must(db("DELETE", "planb_records", `${mine}&id=in.(${old.map(x => x.id).join(",")})`));
        return send(200, { ok: true, id });
      }
      return err(405, "method");
    }

    const m = path.match(/^\/records\/(r_[0-9a-f]{12})$/);
    if (m) {
      const one = `${mine}&id=eq.${m[1]}`;   // 늘 "내 것" 조건을 함께 걸어서, 다른 사람의 기록은 '없음'이 돼요
      if (method === "GET") {
        const row = (await must(db("GET", "planb_records", "select=id,created_at,updated_at,data&" + one)))[0];
        return row ? send(200, { ok: true, record: fromRow(row) }) : err(404, "not_found");
      }
      if (method === "PUT") {
        const c = cleanRecord(body); if (!c) return err(400, "bad_record");
        const rows = await must(db("PATCH", "planb_records", one, { data: c, updated_at: new Date().toISOString() }, "return=representation"));
        return rows.length ? send(200, { ok: true, id: m[1] }) : err(404, "not_found");
      }
      if (method === "DELETE") {
        const rows = await must(db("DELETE", "planb_records", one, undefined, "return=representation"));
        return rows.length ? send(200, { ok: true }) : err(404, "not_found");
      }
      return err(405, "method");
    }
    return err(404, "no_api");
  } catch (e) {
    console.error("api error:", e.message);   // 비밀번호·토큰은 남기지 않아요
    return err(500, "server");
  }
};
