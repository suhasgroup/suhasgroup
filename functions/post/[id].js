// Public Suhas Net (native app) post page: Open Graph tags so WhatsApp / Facebook / Messenger / Telegram / X etc.
// show the post's photo, video thumbnail or text. Real visitors see the post and can open it in the app.
// Link format: https://suhasgroup.pages.dev/post/<post-uuid>
const SUPABASE_URL = "https://pokxiylebwzoxunccuwm.supabase.co";
const SUPABASE_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBva3hpeWxlYnd6b3h1bmNjdXdtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ2MDI2MDAsImV4cCI6MjExMDE3ODYwMH0.vmV5UzCIuF41tqrvyFN-OGeAnwxMlqdNTrFGrh7Gkuc";
const PACKAGE = "com.suhasNet.app";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safe = (v) => { try { const u = new URL(String(v || "")); return u.protocol === "https:" ? u.href : ""; } catch { return ""; } };

export async function onRequestGet({ params, request }) {
  const origin = new URL(request.url).origin;
  const id = String(params.id || "");
  let p = null;
  if (UUID.test(id)) {
    try {
      const r = await fetch(SUPABASE_URL + "/rest/v1/rpc/net_public_post", {
        method: "POST",
        headers: { apikey: SUPABASE_ANON, Authorization: "Bearer " + SUPABASE_ANON, "Content-Type": "application/json" },
        body: JSON.stringify({ p_id: id }),
      });
      p = r.ok ? await r.json() : null;
    } catch (_) {}
  }
  const logo = origin + "/assets/suhas-net-icon-512.png";
  const page = origin + "/post/" + id;
  const dl = origin + "/suhasnet";
  const intent = "intent://suhasgroup.pages.dev/post/" + id + "#Intent;scheme=https;package=" + PACKAGE + ";S.browser_fallback_url=" + encodeURIComponent(dl) + ";end";
  if (!p) {
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Post not found — Suhas Net</title><meta name="robots" content="noindex"><meta property="og:title" content="Suhas Net"><meta property="og:image" content="${esc(logo)}"></head><body style="font-family:system-ui,sans-serif;text-align:center;padding:48px 20px"><h2>This post is not available</h2><p><a href="${esc(dl)}">Get the Suhas Net app</a></p></body></html>`;
    return new Response(html, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  }
  const img = safe(p.image_url), vid = safe(p.video_url), poster = safe(p.video_poster);
  const text = String(p.body || "").replace(/\s+/g, " ").trim();
  const author = p.author || "Suhas Net member";
  const title = text ? (text.length > 70 ? text.slice(0, 67) + "…" : text) + " — " + author : (vid ? "Video" : img ? "Photo" : "Post") + " by " + author;
  const desc = (text || (p.headline || "Shared on Suhas Net")).slice(0, 200);
  const ogImage = img || poster || logo;
  const meta = [
    ["og:site_name", "Suhas Net"], ["og:title", title], ["og:description", desc], ["og:url", page], ["og:image", ogImage],
  ];
  let ogType = "article";
  let extra = "";
  if (vid) {
    ogType = "video.other";
    extra = `<meta property="og:video" content="${esc(vid)}"><meta property="og:video:secure_url" content="${esc(vid)}"><meta property="og:video:type" content="video/mp4"><meta property="og:video:width" content="720"><meta property="og:video:height" content="1280">`;
  }
  const media = vid
    ? `<video src="${esc(vid)}" ${poster ? 'poster="' + esc(poster) + '"' : ""} controls playsinline preload="metadata" style="width:100%;display:block;background:#000;max-height:70vh"></video>`
    : img ? `<img src="${esc(img)}" alt="" style="width:100%;display:block">` : "";
  const avatar = safe(p.avatar_url);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${esc(page)}">
<meta property="og:type" content="${ogType}">
${meta.map(([k, v]) => '<meta property="' + k + '" content="' + esc(v) + '">').join("")}
${extra}
<meta name="twitter:card" content="${vid ? "player" : "summary_large_image"}"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(ogImage)}">
<style>body{margin:0;background:#f3f2ef;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1d2226}.c{max-width:560px;margin:0 auto;background:#fff;min-height:100vh}.h{display:flex;gap:10px;align-items:center;padding:14px}.h img{width:44px;height:44px;border-radius:50%;object-fit:cover;background:#ddd}.b{padding:0 14px 14px;white-space:pre-wrap;line-height:1.45;font-size:15px}.btn{display:block;margin:14px;background:#0a66c2;color:#fff;text-align:center;text-decoration:none;font-weight:600;padding:13px;border-radius:26px}.btn.g{background:#fff;color:#0a66c2;border:1px solid #0a66c2;margin-top:0}.s{font-size:12px;color:#6b7785}</style></head>
<body><div class="c"><div class="h">${avatar ? '<img src="' + esc(avatar) + '" alt="">' : ""}<div><b>${esc(author)}</b><div class="s">${esc(p.headline || "Suhas Net")}</div></div></div>
${text ? '<div class="b">' + esc(String(p.body)) + "</div>" : ""}${media}
<a class="btn" href="${esc(intent)}">Open in Suhas Net app</a><a class="btn g" href="${esc(dl)}">Download the app</a></div></body></html>`;
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60" } });
}
