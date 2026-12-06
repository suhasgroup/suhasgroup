// Suhas accounts API (Cloudflare Pages Function + D1 + WorkOS).
// WorkOS verifies email/password; this function then issues the app session tokens.
// Secrets (WorkOS key, signing secret) live in the private D1 table `secrets`, never in this repo.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const enc = new TextEncoder();
const ACCESS_TTL = 3600, REFRESH_TTL = 60 * 24 * 3600;

async function secrets(DB) {
  const { results } = await DB.prepare("select k,v from secrets").all();
  const s = {}; for (const r of results) s[r.k] = r.v; return s;
}
async function hmac(secret, data) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}
async function signJwt(secret, payload) {
  const h = b64u(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const p = b64u(enc.encode(JSON.stringify(payload)));
  return h + "." + p + "." + (await hmac(secret, h + "." + p));
}
async function sha256(s) { return b64u(await crypto.subtle.digest("SHA-256", enc.encode(s))); }

async function workosGet(sec, path) {
  const r = await fetch("https://api.workos.com" + path, { headers: { Authorization: "Bearer " + sec.workos_api_key } });
  let data = null; try { data = await r.json(); } catch (_) {}
  return { ok: r.ok, status: r.status, data };
}
async function workos(sec, path, body, method) {
  const r = await fetch("https://api.workos.com" + path, {
    method: method || "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + sec.workos_api_key },
    body: JSON.stringify(body),
  });
  let data = null; try { data = await r.json(); } catch (_) {}
  return { ok: r.ok, status: r.status, data };
}
async function authenticate(sec, email, password) {
  return workos(sec, "/user_management/authenticate", {
    client_id: sec.workos_client_id, client_secret: sec.workos_api_key,
    grant_type: "password", email, password,
  });
}
async function issue(DB, sec, row) {
  const now = Math.floor(Date.now() / 1000);
  const access = await signJwt(sec.jwt_secret, { sub: row.net_id, email: row.email, role: "authenticated", iat: now, exp: now + ACCESS_TTL });
  const refresh = crypto.randomUUID() + crypto.randomUUID();
  await DB.prepare("insert into refresh_tokens(hash,user_id,expires_at) values(?,?,?)").bind(await sha256(refresh), row.net_id, now + REFRESH_TTL).run();
  return { access_token: access, refresh_token: refresh, expires_in: ACCESS_TTL, user: { id: row.net_id, email: row.email, full_name: row.full_name || "" } };
}

export async function onRequest({ request, env, params }) {
  if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
  const DB = env.DB;
  if (!DB) return json({ error: "server_not_configured" }, 503);
  await DB.prepare("create table if not exists refresh_tokens(hash text primary key,user_id text not null,expires_at integer not null)").run();
  const sec = await secrets(DB);
  if (!sec.jwt_secret) return json({ error: "server_not_configured" }, 503);
  let body = {}; try { body = request.method === "POST" ? await request.json() : {}; } catch (_) {}
  const email = String(body.email || "").trim().toLowerCase();
  const action = params.action;

  if (action === "diag") {
    // Safe self-check (no secrets, no emails): shows whether login backup is wired correctly.
    const out = { db: true, has: {}, hashes: {}, legacy: 0, imported: 0 };
    for (const k of ["workos_api_key", "workos_client_id", "jwt_secret"]) out.has[k] = !!sec[k];
    const rows = (await DB.prepare("select substr(password_hash,1,4) p, count(*) c, sum(imported) i from legacy_users group by p").all()).results || [];
    for (const r of rows) { out.hashes[r.p || "none"] = r.c; out.legacy += r.c; out.imported += r.i || 0; }
    try {
      const w = await fetch("https://api.workos.com/user_management/users?limit=1", { headers: { Authorization: "Bearer " + sec.workos_api_key } });
      out.workos_list_status = w.status;
      const m = await fetch("https://api.workos.com/user_management/authenticate", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_id: sec.workos_client_id, client_secret: sec.workos_api_key, grant_type: "password", email: "diag@invalid.test", password: "x" }) });
      out.workos_auth_probe_status = m.status; // 400/401/404 = key+client accepted, 401 with invalid_client = wrong key/client
      try { out.workos_auth_probe_code = (await m.json()).code || null; } catch (_) {}
    } catch (e) { out.workos_error = String(e && e.message || e); }
    return json(out);
  }

  if (action === "login") {
    const password = String(body.password || "");
    if (!email || !password) return json({ error: "missing_fields" }, 400);
    let row = await DB.prepare("select * from legacy_users where email=?").bind(email).first();
    let r = await authenticate(sec, email, password);
    const dbg = { legacy: !!row, imported: row ? !!row.imported : null, auth1: r.status, auth1_code: r.data && r.data.code, tries: [] };
    if (!r.ok && r.status !== 403 && row) {
      // Existing member: the Suhas Net and Suhas Messenger passwords may differ, so try each saved hash in turn.
      const hashes = [row.password_hash, row.messenger_hash].filter((h, i, a) => h && a.indexOf(h) === i);
      const parts = (row.full_name || "").split(" ");
      for (const h of hashes) {
        let wid = row.workos_id;
        if (!wid) {
          const f = await workosGet(sec, "/user_management/users?email=" + encodeURIComponent(email));
          wid = f.data && f.data.data && f.data.data[0] && f.data.data[0].id || null;
        }
        let c;
        if (wid) c = await workos(sec, "/user_management/users/" + wid, { password_hash: h, password_hash_type: "bcrypt", email_verified: true }, "PUT");
        else c = await workos(sec, "/user_management/users", {
          email, password_hash: h, password_hash_type: "bcrypt", email_verified: true,
          first_name: parts[0] || undefined, last_name: parts.slice(1).join(" ") || undefined, external_id: row.net_id,
        });
        dbg.tries.push(c.status);
        if (!c.ok) continue;
        if (!wid && c.data && c.data.id) wid = c.data.id;
        await DB.prepare("update legacy_users set imported=1, workos_id=coalesce(?,workos_id) where email=?").bind(wid || null, email).run();
        row.workos_id = wid || row.workos_id;
        r = await authenticate(sec, email, password);
        dbg.tries.push(r.status);
        if (r.ok) break;
      }
    }
    if (!r.ok) return json(body.debug === true ? { error: "invalid_credentials", dbg } : { error: "invalid_credentials" }, 401);
    if (!row) {
      const id = crypto.randomUUID();
      await DB.prepare("insert into legacy_users(email,net_id,messenger_id,full_name,created_at,workos_id,imported) values(?,?,?,?,datetime('now'),?,1)")
        .bind(email, id, id, (r.data.user && (r.data.user.first_name || "")) || "", r.data.user && r.data.user.id).run();
      row = await DB.prepare("select * from legacy_users where email=?").bind(email).first();
    }
    return json(await issue(DB, sec, row));
  }

  if (action === "signup") {
    const password = String(body.password || ""), name = String(body.full_name || "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || password.length < 6) return json({ error: "invalid_input" }, 400);
    const parts = name.split(" ");
    const id = crypto.randomUUID();
    const c = await workos(sec, "/user_management/users", {
      email, password, email_verified: true, first_name: parts[0] || undefined, last_name: parts.slice(1).join(" ") || undefined, external_id: id,
    });
    if (!c.ok) return json({ error: c.status === 409 || c.status === 422 ? "email_exists" : "signup_failed", detail: c.data && c.data.message }, c.status === 409 || c.status === 422 ? 409 : 400);
    await DB.prepare("insert or ignore into legacy_users(email,net_id,messenger_id,full_name,created_at,workos_id,imported) values(?,?,?,?,datetime('now'),?,1)")
      .bind(email, id, id, name, c.data.id).run();
    const row = await DB.prepare("select * from legacy_users where email=?").bind(email).first();
    return json(await issue(DB, sec, row), 201);
  }

  if (action === "refresh") {
    const token = String(body.refresh_token || "");
    const h = await sha256(token), now = Math.floor(Date.now() / 1000);
    const t = await DB.prepare("select * from refresh_tokens where hash=? and expires_at>?").bind(h, now).first();
    if (!t) return json({ error: "invalid_refresh" }, 401);
    await DB.prepare("delete from refresh_tokens where hash=?").bind(h).run();
    const row = await DB.prepare("select * from legacy_users where net_id=?").bind(t.user_id).first();
    if (!row) return json({ error: "invalid_refresh" }, 401);
    return json(await issue(DB, sec, row));
  }

  if (action === "forgot") {
    if (email) await workos(sec, "/user_management/password_reset", { email });
    return json({ ok: true }); // never reveal whether the email exists
  }

  if (action === "reset") {
    const r = await workos(sec, "/user_management/password_reset/confirm", { token: String(body.token || ""), new_password: String(body.password || "") });
    return r.ok ? json({ ok: true }) : json({ error: "reset_failed" }, 400);
  }

  if (action === "logout") {
    if (body.refresh_token) await DB.prepare("delete from refresh_tokens where hash=?").bind(await sha256(String(body.refresh_token))).run();
    return json({ ok: true });
  }

  return json({ error: "not_found" }, 404);
}
