// SUHAS AI TECH - 3x daily auto post (Dhaka 08:00, 13:30, 17:30). Facebook Page, Suhas Net, Instagram auto; LinkedIn only on owner approval (a=linkedin), always with picture.
// Picture: real camera photo from Pexels (free licence), 2560x1440, owner logo top-right. No AI-generated pictures.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Image } from "https://deno.land/x/imagescript@1.3.0/mod.ts";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const AI = Deno.env.get("AI_API_KEY") || "";
const MODELS = [...new Set([(Deno.env.get("AI_MODEL") || "").replace(/^models\//, "").trim(), "gemini-3.5-flash-lite", "gemini-3.8-flash"].filter((m) => m.startsWith("gemini-")))];
const G = "https://graph.facebook.com/v21.0";
const SLOTS: Record<string, number> = { morning: 480, afternoon: 810, evening: 1050 };
const W = 2560, H = 1440;
const TOPICS = ["Garments industry knowledge: quality control and AQL in simple words", "Leadership lesson for line supervisors and managers", "A worldwide issue in fashion supply chains and what it means for Bangladesh", "Knowledge share: how a T-shirt goes from cotton to shop", "Learning: communication skills that make a good leader", "Sustainability and compliance expectations of global apparel buyers", "Merchandiser career path and skills", "Leadership: how to build trust in a factory team", "Easy job search and CV tip for the garments industry", "Productivity and line balancing basics", "How AI and automation are changing jobs worldwide", "Workplace safety habits every worker should know", "Learning: useful workplace English phrases"];
// Pexels photo ids.
const QC = [31091547, 8030156, 6461076, 17833394, 31091541];
const FACTORY = [31031051, 31591493, 31212938, 31091541, 13206031, 5830696];
const TEAM = [8518623, 5945809, 3182772, 7640801, 5945799, 7495644];
const JOB = [18848927, 5989931, 5989941, 18848926, 5439153];
const LEARN = [5185082, 7594221, 4145194, 8091212, 6345285, 5912280, 3059749];
const SAFETY = [15947456, 10871621];
// One pool per topic above, in the same order.
const PHOTOS: number[][] = [QC, TEAM, FACTORY, FACTORY, TEAM, QC, TEAM, FACTORY, JOB, FACTORY, LEARN, SAFETY, LEARN];
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
async function get(table: string, key: string) { const { data } = await sb.from(table).select("value").eq("key", key).maybeSingle(); return data?.value ? String(data.value) : ""; }
const secret = (k: string) => get("aitech_secrets", k);
const setting = (k: string) => get("aitech_settings", k);
async function graph(path: string, params: Record<string, string> = {}, method = "GET") {
  const tok = await secret("fb_page_token"); if (!tok) throw new Error("Facebook Page token not set");
  const q = new URLSearchParams({ ...params, access_token: tok });
  const app = await secret("fb_app_secret");
  if (app) { const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(app), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(tok)); q.set("appsecret_proof", [...new Uint8Array(sig)].map((x) => x.toString(16).padStart(2, "0")).join("")); }
  const r = await fetch(G + path + (method === "GET" ? "?" + q : ""), { method, body: method === "GET" ? undefined : q, signal: AbortSignal.timeout(30000) });
  const d: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("Meta " + r.status + ": " + String(d?.error?.message ?? "").slice(0, 180));
  return d;
}
async function write(topic: string) {
  const sys = "You write one social media post for SUHAS Group (Bangladesh, garments HR and recruitment) that readers in Bangladesh and worldwide can follow. Simple Bangla in Bangla script, then a 2-3 line English summary. Strong first line, 4-6 short useful lines, one genuine question at the end, at most 3 emojis, then 8-10 hashtags mixing global ones with #SuhasGroup #Garments #RMG #Bangladesh. Keep the post under 1100 characters. Only well-known true facts: never invent news, statistics, names, laws or salaries. No politics or religion, no job promises, never ask for money or personal data. Return JSON {\"text\":\"\"}";
  let last = "AI key missing";
  for (const m of AI ? MODELS : []) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": AI }, body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents: [{ role: "user", parts: [{ text: "Topic: " + topic }] }], generationConfig: { maxOutputTokens: 8192, temperature: 0.8, responseMimeType: "application/json" } }), signal: AbortSignal.timeout(30000) });
      const d: any = await r.json();
      if (!r.ok) { last = "HTTP " + r.status + " " + m; continue; }
      const t = (d?.candidates?.[0]?.content?.parts ?? []).map((x: any) => x?.text ?? "").join("");
      const o = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
      const text = String(o.text ?? "").trim().slice(0, 2100);
      if (text.length > 80 && !/(guaranteed|sure job|send money|bkash|nagad|password|\botp\b)/i.test(text)) return { text };
      last = "unsafe or empty text";
    } catch (e) { last = String((e as Error).message).slice(0, 80) + " " + m; }
  }
  throw new Error("AI failed: " + last);
}
// Owner's logo from storage (aitech-posters/branding/logo.png). White outer background is made transparent.
async function logo(): Promise<Image | null> {
  try {
    const { data } = await sb.storage.from("aitech-posters").download("branding/logo.png");
    if (!data) return null;
    const img = ((await Image.decode(new Uint8Array(await data.arrayBuffer()))) as Image).resize(127, Image.RESIZE_AUTO) as Image;
    const w = img.width, h = img.height, seen = new Uint8Array(w * h), stack: number[] = [];
    for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
    for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
    while (stack.length) {
      const i = stack.pop()!; if (seen[i]) continue; seen[i] = 1;
      const x = i % w, y = Math.floor(i / w), c = img.getPixelAt(x + 1, y + 1);
      const white = ((c >>> 24) & 255) > 242 && ((c >>> 16) & 255) > 242 && ((c >>> 8) & 255) > 242;
      if (!white && (c & 255) > 10) continue;
      img.setPixelAt(x + 1, y + 1, 0x00000000);
      if (x > 0) stack.push(i - 1); if (x < w - 1) stack.push(i + 1); if (y > 0) stack.push(i - w); if (y < h - 1) stack.push(i + w);
    }
    return img;
  } catch (_) { return null; }
}
// n is the running slot number: each time a topic returns, the next photo of its pool is used.
async function picture(n: number) {
  const pool = PHOTOS[n % TOPICS.length], start = Math.floor(n / TOPICS.length);
  let raw: Uint8Array | null = null;
  for (let i = 0; i < pool.length && !raw; i++) {
    const id = pool[(start + i) % pool.length];
    try {
      const r = await fetch(`https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&fit=crop&w=${W}&h=${H}`, { signal: AbortSignal.timeout(30000) });
      const b = new Uint8Array(await r.arrayBuffer());
      if (r.ok && b.length > 20000 && (r.headers.get("content-type") || "").startsWith("image/jpeg")) raw = b;
    } catch (_) { /* try the next photo */ }
  }
  if (!raw) throw new Error("Photo download failed");
  let img = (await Image.decode(raw)) as Image;
  if (img.width !== W || img.height !== H) img = img.cover(W, H) as Image;
  const mark = await logo();
  if (mark) img.composite(mark, img.width - mark.width - 40, 40);
  else try {
    const f = await fetch("https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-Bold.ttf", { signal: AbortSignal.timeout(8000) });
    if (f.ok) { const label = await Image.renderText(new Uint8Array(await f.arrayBuffer()), 24, "SUHAS GROUP", 0x0b1a33ff); const box = new Image(label.width + 28, label.height + 16).fill(0xffffffe6); box.composite(label, 14, 8); img.composite(box, img.width - box.width - 40, 40); }
  } catch (_) { /* post without watermark */ }
  const path = `auto/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.jpg`;
  const up = await sb.storage.from("aitech-posters").upload(path, await img.encodeJPEG(92), { contentType: "image/jpeg" });
  if (up.error) throw new Error("Image save failed: " + up.error.message);
  return sb.storage.from("aitech-posters").getPublicUrl(path).data.publicUrl;
}
// Per-app watermark: that app's icon + account name, bottom right, no backing plate.
const MARKS: Record<string, string> = { facebook: "Hasnainpvt", instagram: "Flhasnain", threads: "Hasnainpvt", linkedin: "Hasnainpvt" };
const SELF = Deno.env.get("SUPABASE_URL")! + "/functions/v1/aitech-autopost";
const PUBLIC = Deno.env.get("SUPABASE_URL")! + "/storage/v1/object/public/aitech-posters/";
async function glyph(name: string, color: string, size: number) {
  const r = await fetch(`https://cdn.jsdelivr.net/npm/simple-icons@13.21.0/icons/${name}.svg`, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("Icon unavailable: " + name);
  return await Image.renderSVG((await r.text()).replace("<svg ", `<svg fill="${color}" `), size, 2);
}
async function icon(p: string, font: Uint8Array): Promise<Image> {
  const S = 92, box = new Image(S, S);
  if (p === "facebook") {
    box.fill(0xffffffff).roundCorners(S / 2);
    box.composite(await glyph("facebook", "#0866ff", S), 0, 0);
  } else if (p === "instagram") {
    box.fill((x: number, y: number) => {
      const t = Math.min(1, Math.max(0, (x + (S - y)) / (2 * S)));
      const [a, b, k] = t < 0.5 ? [[254, 218, 117], [214, 41, 118], t * 2] : [[214, 41, 118], [79, 91, 213], (t - 0.5) * 2];
      const c = (i: number) => Math.round(a[i] + (b[i] - a[i]) * (k as number));
      return ((c(0) << 24) | (c(1) << 16) | (c(2) << 8) | 255) >>> 0;
    }).roundCorners(20);
    box.composite(await glyph("instagram", "#ffffff", 62), 15, 15);
  } else if (p === "threads") {
    box.fill(0x000000ff).roundCorners(20);
    box.composite(await glyph("threads", "#ffffff", 56), 18, 18);
  } else {
    box.fill(0x0a66c2ff).roundCorners(16);
    const t = await Image.renderText(font, 64, "in", 0xffffffff);
    box.composite(t, Math.round((S - t.width) / 2), Math.round((S - t.height) / 2));
  }
  return box;
}
async function mark(base: string, p: string) {
  if (!MARKS[p] || !base.startsWith(PUBLIC)) throw new Error("Bad watermark request");
  const src = await fetch(base, { signal: AbortSignal.timeout(20000) });
  if (!src.ok) throw new Error("Picture not found");
  const img = (await Image.decode(new Uint8Array(await src.arrayBuffer()))) as Image;
  const f = await fetch("https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-Bold.ttf", { signal: AbortSignal.timeout(10000) });
  if (!f.ok) throw new Error("Watermark font unavailable");
  const font = new Uint8Array(await f.arrayBuffer());
  const name = await Image.renderText(font, 64, MARKS[p], 0xffffffff);
  const shade = await Image.renderText(font, 64, MARKS[p], 0x000000b0);
  const x = img.width - name.width - 64, cy = img.height - 100, ty = Math.round(cy - name.height / 2);
  for (const [dx, dy] of [[4, 4], [-2, 2], [2, -2]]) img.composite(shade, x + dx, ty + dy);
  img.composite(name, x, ty);
  img.composite(await icon(p, font), x - 92 - 24, cy - 46);
  const path = base.slice(PUBLIC.length).replace(/\.jpg$/, "") + "-" + p + ".jpg";
  const up = await sb.storage.from("aitech-posters").upload(path, await img.encodeJPEG(92), { contentType: "image/jpeg", upsert: true });
  if (up.error) throw new Error("Image save failed: " + up.error.message);
  return PUBLIC + path;
}
// Each watermark runs in its own request so one picture never exceeds the worker's CPU limit. Falls back to the clean picture.
async function marked(base: string, p: string) {
  try {
    const r = await fetch(SELF + "?a=mark", { method: "POST", headers: { "Content-Type": "application/json", "x-cron-key": await secret("autopost_key") }, body: JSON.stringify({ base, p }), signal: AbortSignal.timeout(60000) });
    const d: any = await r.json().catch(() => ({}));
    if (!r.ok || !d.url) throw new Error(String(d.error ?? "HTTP " + r.status));
    return String(d.url);
  } catch (e) {
    await sb.from("aitech_events").insert({ who: "Autopost", text: (p + " watermark failed: " + (e as Error).message).slice(0, 300), kind: "warn" });
    return base;
  }
}
async function linkedin(text: string, url: string) {
  const tok = await secret("linkedin_token"); if (!tok) throw new Error("LinkedIn is not connected");
  const h = { "Content-Type": "application/json", Authorization: "Bearer " + tok, "X-Restli-Protocol-Version": "2.0.0" };
  const u: any = await (await fetch("https://api.linkedin.com/v2/userinfo", { headers: h })).json();
  if (!u.sub) throw new Error("LinkedIn token expired: connect again");
  const owner = "urn:li:person:" + u.sub;
  const rg = await fetch("https://api.linkedin.com/v2/assets?action=registerUpload", { method: "POST", headers: h, body: JSON.stringify({ registerUploadRequest: { recipes: ["urn:li:digitalmediaRecipe:feedshare-image"], owner, serviceRelationships: [{ relationshipType: "OWNER", identifier: "urn:li:userGeneratedContent" }] } }) });
  const rd: any = await rg.json();
  const up = rd?.value?.uploadMechanism?.["com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"]?.uploadUrl, asset = rd?.value?.asset;
  if (!up || !asset) throw new Error("LinkedIn image upload not accepted");
  const bin = await (await fetch(url)).arrayBuffer();
  const pu = await fetch(up, { method: "PUT", headers: { Authorization: "Bearer " + tok }, body: bin });
  if (!pu.ok) throw new Error("LinkedIn image upload " + pu.status);
  const r = await fetch("https://api.linkedin.com/v2/ugcPosts", { method: "POST", headers: h, body: JSON.stringify({ author: owner, lifecycleState: "PUBLISHED", specificContent: { "com.linkedin.ugc.ShareContent": { shareCommentary: { text }, shareMediaCategory: "IMAGE", media: [{ status: "READY", media: asset }] } }, visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" } }) });
  const d: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("LinkedIn " + r.status + ": " + String(d?.message ?? "").slice(0, 180));
  return String(d.id ?? r.headers.get("x-restli-id") ?? "");
}
async function instagramId() { const d = await graph("/me", { fields: "instagram_business_account" }); return String(d?.instagram_business_account?.id ?? ""); }
async function run(slot: string, day: string) {
  const claim = `auto3:${day}:${slot}`;
  const c = await sb.from("aitech_settings").insert({ key: claim, value: "running" });
  if (c.error) return;
  let text = "", url = "", topic = "";
  try {
    const n = Math.floor(Date.parse(day) / 86400000) * 3 + Object.keys(SLOTS).indexOf(slot);
    topic = TOPICS[n % TOPICS.length];
    const w = await write(topic); text = w.text; url = await picture(n);
  } catch (e) {
    await sb.from("aitech_settings").delete().eq("key", claim);
    await sb.from("aitech_events").insert({ who: "Autopost", text: (slot + " post failed: " + (e as Error).message).slice(0, 400), kind: "warn" });
    return;
  }
  const done: string[] = [], failed: string[] = [];
  const record = async (channel: string, status: string, result: string, error: string | null, pic = url) => {
    await sb.from("aitech_posts").insert({ channel, text, topic, source: "auto3", status, result, error, image_url: pic, meta: { slot, day, base: url }, published_at: status === "published" ? new Date().toISOString() : null });
  };
  const send = async (channel: string, label: string, fn: () => Promise<string>, pic = url) => {
    try { await record(channel, "published", await fn(), null, pic); done.push(label); }
    catch (e) { const m = String((e as Error).message).slice(0, 200); await record(channel, "failed", "", m, pic); failed.push(label + " (" + m + ")"); }
  };
  // aitech-social posts the Facebook record's picture to Threads, so that record keeps the Threads-marked copy.
  const fbPic = await marked(url, "facebook"), thPic = await marked(url, "threads");
  await send("facebook_page", "Facebook", async () => { const d = await graph("/me/photos", { url: fbPic, caption: text }, "POST"); return String(d.post_id ?? d.id); }, thPic);
  await send("suhas_net", "Suhas Net", async () => {
    const uid = await setting("net_author_id"); if (!uid) throw new Error("author account not set");
    const { data, error } = await sb.from("suhas_posts").insert({ user_id: uid, content: text, media_url: url, media_type: "image", audience: "public", metadata: { source_app: "suhas_net", ai_post: true } }).select("id").single();
    if (error) throw new Error(error.message); return String(data.id);
  });
  let ig = ""; try { ig = await instagramId(); } catch (_) { /* not connected */ }
  const igPic = ig ? await marked(url, "instagram") : url;
  if (ig) await send("instagram", "Instagram", async () => {
    const m = await graph(`/${ig}/media`, { image_url: igPic, caption: text }, "POST");
    await new Promise((ok) => setTimeout(ok, 8000));
    const p = await graph(`/${ig}/media_publish`, { creation_id: String(m.id) }, "POST"); return String(p.id);
  }, igPic);
  await record("linkedin_personal", "draft", "", null, await marked(url, "linkedin"));
  await sb.from("aitech_settings").update({ value: "done" }).eq("key", claim);
  await sb.from("aitech_chat").insert({ w: "m", msg: (`Sir, ${slot} post: ${done.join(", ") || "kono jaygay hoyni"} published.` + (failed.length ? " Failed: " + failed.join("; ") : "") + " LinkedIn draft approval-er jonno ready.").slice(0, 1500) });
}
Deno.serve(async (req) => {
  const key = await secret("autopost_key");
  if (!key || req.headers.get("x-cron-key") !== key) return J({ error: "Not allowed" }, 403);
  const a = new URL(req.url).searchParams.get("a") || "tick";
  try {
    if (a === "mark") { const b: any = await req.json().catch(() => ({})); return J({ url: await mark(String(b.base ?? ""), String(b.p ?? "")) }); }
    if (a === "check") {
      let facebook = "", instagram = "";
      try { facebook = String((await graph("/me", { fields: "name" })).name); } catch (e) { facebook = (e as Error).message; }
      try { const id = await instagramId(); instagram = id ? "connected @" + String((await graph("/" + id, { fields: "username" })).username) : "no Instagram business account linked to the Page"; } catch (e) { instagram = (e as Error).message; }
      return J({ facebook, instagram, suhas_net_author: !!(await setting("net_author_id")), logo: !!(await logo()) });
    }
    if (a === "preview") { const base = await picture(1), out: Record<string, string> = {}; for (const p of Object.keys(MARKS)) out[p] = await marked(base, p); return J({ base, ...out }); }
    if (a === "linkedin") {
      const b: any = await req.json().catch(() => ({}));
      const { data: p } = await sb.from("aitech_posts").update({ status: "publishing" }).eq("id", String(b.id ?? "")).eq("channel", "linkedin_personal").eq("status", "draft").select("id,text,image_url").maybeSingle();
      if (!p) return J({ error: "No unpublished LinkedIn draft with that id" }, 404);
      try {
        if (!p.image_url) throw new Error("Draft has no picture");
        const id = await linkedin(p.text, p.image_url);
        await sb.from("aitech_posts").update({ status: "published", result: id, error: null, published_at: new Date().toISOString() }).eq("id", p.id);
        return J({ published: id });
      } catch (e) {
        const m = String((e as Error).message).slice(0, 200);
        await sb.from("aitech_posts").update({ status: "draft", error: m }).eq("id", p.id);
        return J({ error: m }, 502);
      }
    }
    const now = new Date(Date.now() + 6 * 3600000), min = now.getUTCHours() * 60 + now.getUTCMinutes();
    const slot = Object.keys(SLOTS).find((s) => min >= SLOTS[s] && min < SLOTS[s] + 40);
    if (!slot) return J({ skipped: "not a post time" });
    const job = run(slot, now.toISOString().slice(0, 10));
    try { (globalThis as any).EdgeRuntime.waitUntil(job); } catch (_) { await job; }
    return J({ started: slot });
  } catch (e) { return J({ error: String((e as Error).message).slice(0, 200) }, 500); }
});

