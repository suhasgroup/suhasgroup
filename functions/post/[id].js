// Public SUHAS NET post page.
// Provides Facebook/Open Graph previews and Android App Links for current numeric SUHAS NET posts.
// Retains legacy UUID post support. Only public posts are exposed.
const CURRENT_URL = "https://ehvgxbifqtyajeersnvq.supabase.co";
const CURRENT_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVodmd4YmlmcXR5YWplZXJzbnZxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM5ODYzMTQsImV4cCI6MjEwOTU2MjMxNH0.W_d6eHPWk0V7SNnJF5Vd9AxbG8SVqMjmHhIzmVOoaGY";
const LEGACY_URL = "https://pokxiylebwzoxunccuwm.supabase.co";
const LEGACY_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBva3hpeWxlYnd6b3h1bmNjdXdtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ2MDI2MDAsImV4cCI6MjExMDE3ODYwMH0.vmV5UzCIuF41tqrvyFN-OGeAnwxMlqdNTrFGrh7Gkuc";
const PACKAGE = "com.suhasNet.app";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERIC = /^\d{1,18}$/;
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safe = (v) => { try { const u = new URL(String(v || "")); return u.protocol === "https:" ? u.href : ""; } catch { return ""; } };

async function loadCurrentPost(id) {
  const endpoint = CURRENT_URL + "/rest/v1/suhas_posts?id=eq." + encodeURIComponent(id) +
    "&audience=eq.public&select=id,user_id,content,media_url,media_type,metadata&limit=1";
  const response = await fetch(endpoint, { headers: { apikey: CURRENT_ANON, Authorization: "Bearer " + CURRENT_ANON }, signal: AbortSignal.timeout(12000) });
  const rows = response.ok ? await response.json() : [];
  const p = Array.isArray(rows) ? rows[0] : null;
  if (!p) return null;
  let profile = null;
  if (p.user_id) {
    try {
      const url = CURRENT_URL + "/rest/v1/suhas_public_profiles?user_id=eq." + encodeURIComponent(p.user_id) + "&select=full_name,headline,profile_photo_url&limit=1";
      const r = await fetch(url, { headers: { apikey: CURRENT_ANON, Authorization: "Bearer " + CURRENT_ANON }, signal: AbortSignal.timeout(8000) });
      const rows2 = r.ok ? await r.json() : [];
      profile = Array.isArray(rows2) ? rows2[0] : null;
    } catch (_) {}
  }
  const md = p.metadata && typeof p.metadata === "object" ? p.metadata : {};
  return {
    text: String(p.content || ""),
    media: safe(p.media_url),
    mediaType: String(p.media_type || "").toLowerCase(),
    thumbnail: safe(md.media_thumbnail_url || md.thumbnail_url || md.cover_image_url),
    author: profile && profile.full_name || "Suhas Net member",
    headline: profile && profile.headline || "SUHAS NET",
    avatar: safe(profile && profile.profile_photo_url),
  };
}

async function loadLegacyPost(id) {
  try {
    const r = await fetch(LEGACY_URL + "/rest/v1/rpc/net_public_post", {
      method: "POST",
      headers: { apikey: LEGACY_ANON, Authorization: "Bearer " + LEGACY_ANON, "Content-Type": "application/json" },
      body: JSON.stringify({ p_id: id }),
      signal: AbortSignal.timeout(12000),
    });
    const p = r.ok ? await r.json() : null;
    if (!p) return null;
    return {
      text: String(p.body || ""),
      media: safe(p.video_url || p.image_url),
      mediaType: p.video_url ? "video/mp4" : p.image_url ? "image" : "",
      thumbnail: safe(p.video_poster),
      author: p.author || "Suhas Net member",
      headline: p.headline || "SUHAS NET",
      avatar: safe(p.avatar_url),
    };
  } catch (_) { return null; }
}

export async function onRequestGet({ params, request }) {
  const origin = new URL(request.url).origin;
  const id = String(params.id || "");
  let p = null;
  if (NUMERIC.test(id)) p = await loadCurrentPost(id);
  else if (UUID.test(id)) p = await loadLegacyPost(id);

  const logo = origin + "/assets/suhas-net-icon-512.png";
  const page = origin + "/post/" + encodeURIComponent(id);
  const web = origin + "/suhas-net/#/post/" + encodeURIComponent(id);
  const download = origin + "/suhasnet/download/";
  const intent = "intent://suhasgroup.pages.dev/post/" + encodeURIComponent(id) +
    "#Intent;scheme=https;package=" + PACKAGE + ";S.browser_fallback_url=" + encodeURIComponent(download) + ";end";

  if (!p) {
    const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Post unavailable — SUHAS NET</title><meta name="robots" content="noindex"><meta property="og:title" content="SUHAS NET"><meta property="og:description" content="This post is private or no longer available."><meta property="og:image" content="' + esc(logo) + '"></head><body style="font-family:system-ui,sans-serif;text-align:center;padding:40px 20px"><h2>This post is private or no longer available</h2><p><a href="' + esc(download) + '">Install SUHAS NET</a></p><p><a href="' + esc(origin + "/suhas-net/") + '">Open SUHAS NET</a></p></body></html>';
    return new Response(html, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  }

  const type = p.mediaType || "";
  const media = safe(p.media);
  const video = type.startsWith("video") || /\.(mp4|webm|mov|m4v|3gp)(?:$|[?#])/i.test(media);
  const audio = type.startsWith("audio") || /\.(mp3|m4a|aac|ogg|wav|flac)(?:$|[?#])/i.test(media);
  const imageMedia = type.startsWith("image") || type.includes("photo") || (!video && !audio && !!media && /\.(png|jpe?g|gif|webp|avif|heic)(?:$|[?#])/i.test(media));
  const avatar = safe(p.avatar);
  const thumbnail = safe(p.thumbnail);
  const image = video ? (thumbnail || logo) : audio ? (thumbnail || avatar || logo) : imageMedia ? (media || thumbnail || logo) : (thumbnail || avatar || logo);
  const text = String(p.text || "").replace(/\\r\\n|\\n|\\r/g, "\n").replace(/\r\n?/g, "\n").trim();
  const description = (text || (video ? "Watch this video on SUHAS NET" : audio ? "Listen on SUHAS NET" : "View this post on SUHAS NET"))
    .replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim().slice(0, 240);
  const title = (p.author || "SUHAS NET member") + " shared a post on SUHAS NET";
  const mediaHtml = video && media
    ? '<video src="' + esc(media) + '" ' + (thumbnail ? 'poster="' + esc(thumbnail) + '"' : "") + ' controls playsinline preload="metadata" style="width:100%;display:block;background:#000;max-height:70vh"></video>'
    : audio && media
      ? '<audio src="' + esc(media) + '" controls style="width:100%;display:block"></audio>'
      : imageMedia && media
        ? '<img src="' + esc(media) + '" alt="" style="width:100%;display:block">'
        : "";
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + esc(title) + '</title><meta name="description" content="' + esc(description) + '"><link rel="canonical" href="' + esc(page) + '">' +
    '<meta property="og:type" content="' + (video ? "video.other" : "article") + '"><meta property="og:site_name" content="SUHAS NET">' +
    '<meta property="og:title" content="' + esc(title) + '"><meta property="og:description" content="' + esc(description) + '">' +
    '<meta property="og:url" content="' + esc(page) + '"><meta property="og:image" content="' + esc(image) + '">' +
    '<meta property="og:image:secure_url" content="' + esc(image) + '"><meta property="og:image:width" content="1280"><meta property="og:image:height" content="720">' +
    '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' + esc(title) + '">' +
    '<meta name="twitter:description" content="' + esc(description) + '"><meta name="twitter:image" content="' + esc(image) + '">' +
    '<style>body{margin:0;background:#f3f6fb;color:#172b4d;font-family:system-ui,Arial,sans-serif}.card{max-width:560px;margin:0 auto;min-height:100vh;background:#fff}.head{display:flex;align-items:center;gap:12px;padding:16px}.avatar{width:44px;height:44px;border-radius:50%;object-fit:cover;background:#e5edf7}.body{padding:0 16px 16px;white-space:pre-wrap;line-height:1.5;font-size:15px}.actions{padding:16px;display:grid;gap:10px}.btn{display:block;text-align:center;padding:14px 16px;border-radius:12px;text-decoration:none;font-weight:750;background:#0b5fff;color:#fff}.btn.alt{background:#edf3ff;color:#17447d;border:1px solid #cbdcf6}.small{font-size:12px;color:#64748b}</style></head><body><main class="card">' +
    '<div class="head">' + (avatar ? '<img class="avatar" src="' + esc(avatar) + '" alt="">' : "") +
    '<div><b>' + esc(p.author || "SUHAS NET member") + '</b><div class="small">' + esc(p.headline || "SUHAS NET") + '</div></div></div>' +
    (text ? '<div class="body">' + esc(text) + '</div>' : "") + mediaHtml +
    '<div class="actions"><a class="btn" href="' + esc(intent) + '">Open in SUHAS NET app</a>' +
    '<a class="btn alt" href="' + esc(download) + '">Join / Install SUHAS NET</a>' +
    '<a class="btn alt" href="' + esc(web) + '">View this post on SUHAS NET web</a></div></main></body></html>';
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60", "X-Content-Type-Options": "nosniff" } });
}
