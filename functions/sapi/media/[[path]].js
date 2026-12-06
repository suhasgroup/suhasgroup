// Free media storage on Cloudflare R2 (no egress fees). GET is public (Range supported for video); PUT needs a Suhas login token.
const enc = new TextEncoder();
const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,HEAD,PUT,OPTIONS", "Access-Control-Allow-Headers": "authorization,content-type,range" };
const MAX = 95 * 1024 * 1024;

async function userFromToken(DB, token) {
  const parts = (token || "").split(".");
  if (parts.length !== 3) return null;
  const row = await DB.prepare("SELECT v FROM secrets WHERE k='jwt_secret'").first();
  if (!row) return null;
  const key = await crypto.subtle.importKey("raw", enc.encode(row.v), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = b64u(await crypto.subtle.sign("HMAC", key, enc.encode(parts[0] + "." + parts[1])));
  if (sig !== parts[2]) return null;
  let p; try { p = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch (_) { return null; }
  if (!p.sub || (p.exp && p.exp < Date.now() / 1000)) return null;
  return p.sub;
}

export async function onRequest({ request, env, params }) {
  if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
  const bucket = env.MEDIA;
  if (!bucket) return new Response("storage_not_configured", { status: 503, headers: CORS });
  const path = (Array.isArray(params.path) ? params.path.join("/") : params.path || "").replace(/\.\./g, "");
  if (!path) return new Response("not_found", { status: 404, headers: CORS });

  if (request.method === "PUT" && path.startsWith("apk/")) {
    // Official app installers: only the build pipeline (holding the upload key) may publish them.
    const row = await env.DB.prepare("SELECT v FROM secrets WHERE k='apk_upload_key'").first();
    const given = request.headers.get("x-upload-key") || "";
    if (!row || !row.v || given.length !== row.v.length || [...given].reduce((a, c, i) => a | (c.charCodeAt(0) ^ row.v.charCodeAt(i)), 0) !== 0)
      return new Response("unauthorized", { status: 401, headers: CORS });
    if (!/^apk\/[A-Za-z0-9._-]+\.apk$/.test(path)) return new Response("bad_path", { status: 400, headers: CORS });
    await bucket.put(path, request.body, { httpMetadata: { contentType: "application/vnd.android.package-archive", contentDisposition: 'attachment; filename="' + path.slice(4) + '"', cacheControl: "no-cache" } });
    return new Response(JSON.stringify({ url: "/sapi/media/" + path }), { status: 201, headers: { ...CORS, "Content-Type": "application/json" } });
  }

  if (request.method === "PUT") {
    const uid = await userFromToken(env.DB, (request.headers.get("authorization") || "").replace(/^Bearer /i, ""));
    if (!uid) return new Response("unauthorized", { status: 401, headers: CORS });
    if (!path.startsWith(uid + "/")) return new Response("forbidden_path", { status: 403, headers: CORS });
    if (Number(request.headers.get("content-length") || 0) > MAX) return new Response("too_large", { status: 413, headers: CORS });
    await bucket.put(path, request.body, { httpMetadata: { contentType: request.headers.get("content-type") || "application/octet-stream" } });
    return new Response(JSON.stringify({ url: "/sapi/media/" + path }), { status: 201, headers: { ...CORS, "Content-Type": "application/json" } });
  }

  if (request.method === "GET" || request.method === "HEAD") {
    const m = /bytes=(\d*)-(\d*)/.exec(request.headers.get("range") || "");
    let opts;
    if (m) { const a = m[1] ? +m[1] : undefined, b = m[2] ? +m[2] : undefined;
      opts = { range: a === undefined ? { suffix: b } : b === undefined ? { offset: a } : { offset: a, length: b - a + 1 } }; }
    const obj = await bucket.get(path, opts);
    if (!obj) return new Response("not_found", { status: 404, headers: CORS });
    const h = new Headers(CORS);
    obj.writeHttpMetadata(h);
    h.set("Accept-Ranges", "bytes"); h.set("Cache-Control", path.startsWith("apk/") ? "no-cache" : "public, max-age=31536000, immutable"); h.set("ETag", obj.httpEtag);
    if (m && obj.range) {
      const off = obj.range.offset ?? (obj.size - obj.range.suffix), len = obj.range.length ?? obj.range.suffix ?? obj.size - off;
      h.set("Content-Range", `bytes ${off}-${off + len - 1}/${obj.size}`); h.set("Content-Length", String(len));
      return new Response(request.method === "HEAD" ? null : obj.body, { status: 206, headers: h });
    }
    h.set("Content-Length", String(obj.size));
    return new Response(request.method === "HEAD" ? null : obj.body, { headers: h });
  }
  return new Response("method_not_allowed", { status: 405, headers: CORS });
}
