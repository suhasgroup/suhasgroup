// Public SUHAS NET post share preview for WhatsApp, Facebook, Messenger and other link crawlers.
// Only public posts are exposed. Private / connections-only posts return a generic not-found page.
const SUPABASE_URL = "https://ehvgxbifqtyajeersnvq.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJhdXRoZW50aWNhdGlvbiIsInJlZiI6ImVodmd4YmlmcXR5YWplZXJzbnZxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM5ODYzMTQsImV4cCI6MjEwOTU2MjMxNH0.W_d6eHPWk0V7SNnJF5Vd9AxbG8SVqMjmHhIzmVOoaGY";
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const safe = v => { try { const u=new URL(String(v||"")); return u.protocol==="https:" ? u.href : ""; } catch { return ""; } };
export async function onRequestGet({ params, request }) {
  const origin = new URL(request.url).origin;
  const id = String(params.id || "");
  const fallback = origin + "/assets/suhas-net-logo-512.png";
  let p = null;
  if (/^\\d{1,18}$/.test(id)) {
    try {
      const url = SUPABASE_URL + "/rest/v1/suhas_posts?id=eq." + encodeURIComponent(id) +
        "&audience=eq.public&select=id,user_id,content,created_at,media_url,media_type,metadata&limit=1";
      const r = await fetch(url, { headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY } });
      const rows = r.ok ? await r.json() : [];
      p = Array.isArray(rows) && rows[0] ? rows[0] : null;
    } catch (_) { /* generic unavailable page below */ }
  }
  const target = origin + "/social.html#/post/" + encodeURIComponent(id);
  if (!p) {
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Post unavailable — Suhas Net</title><meta name="robots" content="noindex"><meta property="og:title" content="Post unavailable — Suhas Net"><meta property="og:description" content="This post is private or no longer available."><meta property="og:image" content="${fallback}"></head><body><p>This post is private or no longer available. <a href="${origin}/social.html">Open Suhas Net</a></p></body></html>`;
    return new Response(html, { status: 404, headers: { "Content-Type":"text/html; charset=utf-8", "Cache-Control":"no-store", "X-Robots-Tag":"noindex" } });
  }
  const media = safe(p.media_url);
  const isVideo = String(p.media_type || "").startsWith("video/");
  const thumb = safe(p.metadata && p.metadata.media_thumbnail_url);
  const image = isVideo ? (thumb || fallback) : (media || fallback);
  const text = String(p.content || "A post on Suhas Net").replace(/https?:\\/\\/\\S+/g,"").replace(/\\s+/g," ").trim();
  const title = (isVideo ? "Video on Suhas Net" : media ? "Photo on Suhas Net" : "Post on Suhas Net");
  const desc = (text || "View this post on Suhas Net").slice(0, 240);
  const videoTags = isVideo && media ? `<meta property="og:video" content="${esc(media)}"><meta property="og:video:secure_url" content="${esc(media)}"><meta property="og:video:type" content="${esc(p.media_type || "video/mp4")}"><meta name="twitter:player:stream" content="${esc(media)}"><meta name="twitter:player:stream:content_type" content="${esc(p.media_type || "video/mp4")}">` : "";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(target)}">
<meta property="og:type" content="${isVideo ? "video.other" : "article"}"><meta property="og:site_name" content="Suhas Net">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(image)}"><meta property="og:image:secure_url" content="${esc(image)}"><meta property="og:image:alt" content="${esc(title)}"><meta property="og:url" content="${esc(origin + "/net/p/" + id)}">
${videoTags}<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(image)}">
<meta http-equiv="refresh" content="0;url=${esc(target)}"></head><body><p>Opening <a href="${esc(target)}">this post on Suhas Net</a>…</p><script>location.replace(${JSON.stringify(target)})</script></body></html>`;
  return new Response(html, { headers: { "Content-Type":"text/html; charset=utf-8", "Cache-Control":"public, max-age=180", "X-Content-Type-Options":"nosniff" } });
}
