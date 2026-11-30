// Public SUHAS NET post share preview for social link crawlers.
// Only public posts are exposed; private and connections-only posts are never leaked.
const SUPABASE_URL = "https://ehvgxbifqtyajeersnvq.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVodmd4YmlmcXR5YWplZXJzbnZxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM5ODYzMTQsImV4cCI6MjEwOTU2MjMxNH0.W_d6eHPWk0V7SNnJF5Vd9AxbG8SVqMjmHhIzmVOoaGY";
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safe = v => { try { const u = new URL(String(v || "")); return u.protocol === "https:" ? u.href : ""; } catch { return ""; } };
export async function onRequestGet({ params, request }) {
  const origin = new URL(request.url).origin, id = String(params.id || "");
  const fallback = origin + "/assets/suhas-net-logo-512.png";
  let p = null;
  if (/^\d{1,18}$/.test(id)) {
    try {
      const endpoint = SUPABASE_URL + "/rest/v1/suhas_posts?id=eq." + encodeURIComponent(id) +
        "&audience=eq.public&select=id,user_id,content,media_url,media_type,metadata&limit=1";
      const response = await fetch(endpoint, { headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY } });
      const rows = response.ok ? await response.json() : [];
      p = Array.isArray(rows) ? rows[0] : null;
    } catch (_) {}
  }
  const target = origin + "/social.html#/post/" + encodeURIComponent(id);
  if (!p) {
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Post unavailable — Suhas Net</title><meta name="robots" content="noindex"><meta property="og:title" content="Post unavailable — Suhas Net"><meta property="og:description" content="This post is private or no longer available."><meta property="og:image" content="${fallback}"></head><body><p>This post is private or no longer available. <a href="${origin}/social.html">Open Suhas Net</a></p></body></html>`;
    return new Response(html, { status: 404, headers: { "Content-Type":"text/html; charset=utf-8", "Cache-Control":"no-store", "X-Robots-Tag":"noindex" } });
  }
  const media = safe(p.media_url), mediaType = String(p.media_type || "").toLowerCase();
  const video = mediaType.startsWith("video") || /\.(mp4|webm|mov|m4v)(?:$|[?#])/i.test(media);
  const audio = mediaType.startsWith("audio") || /\.(mp3|m4a|aac|ogg|wav|flac)(?:$|[?#])/i.test(media);
  // Accept both MIME types (image/jpeg) and app-level labels (image/photo).
  const imageMedia = mediaType.startsWith("image") || mediaType.includes("photo") ||
    (!video && !audio && !!media && /\.(png|jpe?g|gif|webp|avif|heic)(?:$|[?#])/i.test(media));
  let profileImage = "";
  if (p.user_id) {
    try {
      const profileEndpoint = SUPABASE_URL + "/rest/v1/suhas_public_profiles?user_id=eq." +
        encodeURIComponent(p.user_id) + "&select=full_name,profile_photo_url&limit=1";
      const profileResponse = await fetch(profileEndpoint, {
        headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY }
      });
      const profiles = profileResponse.ok ? await profileResponse.json() : [];
      if (Array.isArray(profiles) && profiles[0]) {
        p.author_name = profiles[0].full_name || "";
        profileImage = safe(profiles[0].profile_photo_url);
      }
    } catch (_) {}
  }
  const metadata = p.metadata && typeof p.metadata === "object" ? p.metadata : {};
  let thumbnail = safe(metadata.media_thumbnail_url) ||
    (audio ? safe(metadata.artwork_url || metadata.cover_image_url || metadata.thumbnail_url) : "");
  // Older video posts store generated share thumbnails in the preview table.
  if (video && !thumbnail) {
    try {
      const previewEndpoint = SUPABASE_URL + "/rest/v1/suhas_net_share_previews?post_id=eq." +
        encodeURIComponent(id) + "&select=thumbnail_path&limit=1";
      const previewResponse = await fetch(previewEndpoint, {
        headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY }
      });
      const previews = previewResponse.ok ? await previewResponse.json() : [];
      const path = Array.isArray(previews) && previews[0] && previews[0].thumbnail_path;
      if (path && typeof path === "string") {
        const encodedPath = path.split("/").map(encodeURIComponent).join("/");
        thumbnail = safe(SUPABASE_URL + "/storage/v1/object/public/suhas-max-media/" + encodedPath);
      }
    } catch (_) {}
  }
  const image = video ? (thumbnail || fallback) :
    (imageMedia ? (media || safe(metadata.media_thumbnail_url) || fallback) :
      (thumbnail || profileImage || fallback));
  const description = String(p.content || (audio ? "Listen to this audio on Suhas Net" : video ? "Watch this video on Suhas Net" : "View this post on Suhas Net")).replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim().slice(0, 240);
  const typeLabel = video ? "Video" : audio ? "Audio" : imageMedia ? "Photo" : "Post";
  const title = (p.author_name ? p.author_name + " shared a " : "A ") + typeLabel + " on Suhas Net";
  const videoTags = video && media ? `<meta property="og:video" content="${esc(media)}"><meta property="og:video:secure_url" content="${esc(media)}"><meta property="og:video:type" content="${esc(p.media_type || "video/mp4")}"><meta property="og:video:width" content="720"><meta property="og:video:height" content="1280">` : "";
  const audioTags = audio && media ? `<meta property="og:audio" content="${esc(media)}"><meta property="og:audio:secure_url" content="${esc(media)}"><meta property="og:audio:type" content="${esc(p.media_type || "audio/mpeg")}">` : "";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(origin + "/net/p/" + id)}">
<meta property="og:type" content="${video ? "video.other" : "article"}"><meta property="og:site_name" content="Suhas Net"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${esc(image)}"><meta property="og:image:secure_url" content="${esc(image)}"><meta property="og:image:width" content="1280"><meta property="og:image:height" content="720"><meta property="og:image:alt" content="${esc(title)}"><meta property="og:url" content="${esc(origin + "/net/p/" + id)}">
${videoTags}${audioTags}<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${esc(image)}">
</head><body><p>Opening <a href="${esc(target)}">this post on Suhas Net</a>…</p><script>location.replace(${JSON.stringify(target)})</script></body></html>`;
  return new Response(html, { headers: { "Content-Type":"text/html; charset=utf-8", "Cache-Control":"public, max-age=180", "X-Content-Type-Options":"nosniff" } });
}
