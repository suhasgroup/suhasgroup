// SUHAS AI TECH — Inbox automation (Facebook Messenger live; LinkedIn assisted) + supervisor + "needs" (owner help requests).
// Secrets (Meta tokens) are stored server-side in aitech_secrets (RLS on, no policies) and NEVER returned to any client.
// Replies are sent automatically ONLY when the Owner set Messenger autopilot to "auto"; complaints/payment/legal topics always wait for the Owner.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import encodeAudio from "https://esm.sh/@audio/encode@1.13.0?target=deno";
import decodeOpus from "https://esm.sh/@audio/decode-opus@1.3.3?target=deno";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const sb = createClient(SB_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const LI_ID = String((await sb.from("aitech_settings").select("value").eq("key", "li_client_id").maybeSingle()).data?.value ?? "");
const AI_API_KEY = Deno.env.get("AI_API_KEY") || "";
const MODELS = [...new Set([(Deno.env.get("AI_MODEL") || "").replace(/^models\//, "").trim(), "gemini-3.5-flash-lite", "gemini-3.8-flash"].filter((m) => /^gemini-[A-Za-z0-9._-]{2,90}$/.test(m)))];
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, x-owner-key, x-client-info, apikey, authorization", "Access-Control-Allow-Methods": "POST, GET, OPTIONS", "Content-Type": "application/json" };
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: cors });
const enc = new TextEncoder();
const clean = (v: unknown, max = 1500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
function safeEq(a: string, b: string) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
async function hmac(key: string, body: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(body)));
}
async function graphUrl(path: string, token: string) {
  const app = await secret("fb_app_secret"); if (!app) throw new Error("Facebook App Secret is not configured");
  const u = new URL(path); u.searchParams.set("appsecret_proof", await hmac(app, token)); return u.toString();
}
async function setting(key: string, def: unknown = null) { const { data } = await sb.from("aitech_settings").select("value").eq("key", key).maybeSingle(); return data ? data.value : def; }
async function secret(key: string) { const { data } = await sb.from("aitech_secrets").select("value").eq("key", key).maybeSingle(); return data?.value ? String(data.value) : ""; }
async function ev(who: string, text: string, kind = "info", task_id: string | null = null) { await sb.from("aitech_events").insert({ who, text: text.slice(0, 500), kind, task_id }); }
async function say(msg: string) { await sb.from("aitech_chat").insert({ w: "m", msg: msg.slice(0, 1500) }); }
const CRIT = /\b(refund|invoice|legal|lawyer|court|police|complain|complaint|fraud|scam|cheat|cancel|terminate|threat|sue)\b|প্রতারণা|অভিযোগ/i;

async function ownerOk(req: Request) {
  const k = req.headers.get("x-owner-key") || "";
  if (k.length < 20 || k.length > 200) return false;
  const h = String(await setting("owner_key_hash", ""));
  return !!h && safeEq(await sha256(k), h);
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const transientAI = (status: number) => [408, 429, 500, 502, 503, 504].includes(status);
async function llmJson(system: string, prompt: string, maxTok = 360, temp = 0.3): Promise<any> {
  if (!AI_API_KEY) throw new Error("AI key missing");
  let last = "";
  for (let i = 0; i < MODELS.length; i++) {
    const m = MODELS[i];
    // Retry the preferred model once for temporary overload, then fail over to the next configured Gemini model.
    for (let attempt = 0; attempt < (i === 0 ? 2 : 1); attempt++) {
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
          method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": AI_API_KEY },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: maxTok, temperature: temp, responseMimeType: "application/json" } }),
          signal: AbortSignal.timeout(22000),
        });
        const d = await r.json().catch(() => ({}));
        if (r.ok) { const t = (d?.candidates?.[0]?.content?.parts ?? []).map((x: any) => x?.text ?? "").join("").trim(); if (t) { const a = t.indexOf("{"), z = t.lastIndexOf("}"); return JSON.parse(t.slice(a, z + 1)); } last = "empty"; }
        else last = "HTTP " + r.status + (d?.error?.message ? ": " + clean(d.error.message, 100) : "");
        if (!transientAI(r.status)) break;
      } catch (e) { last = String((e as Error).message).slice(0, 100); }
      if (attempt === 0) await pause(700);
    }
  }
  throw new Error("AI failed after retry and model fallback: " + last);
}

async function draftFor(item: any) {
  // Load independent context concurrently; avoid serial database round-trips.
  let hist = "";
  const [empRes, vacValue, extraValue, historyRows] = await Promise.all([
    sb.from("aitech_employees").select("instructions").eq("id", "inbox").maybeSingle(),
    setting("open_vacancies", ""),
    setting("extra_rules", ""),
    (async () => {
      try {
        let hq = sb.from("aitech_inbox").select("msg,draft,status,created_at").eq("channel", item.channel).neq("id", item.id).gte("created_at", new Date(Date.now() - 60 * 86400e3).toISOString()).order("created_at", { ascending: false }).limit(10);
        hq = item.thread && item.channel !== "facebook_comment" ? hq.eq("thread", item.thread) : hq.eq("name", item.name || "");
        const { data } = await hq;
        return data ?? [];
      } catch { return []; }
    })()
  ]);
  const emp = empRes.data;
  const vac = String(vacValue || "").slice(0, 1200), extra = String(extraValue || "").slice(0, 3000);
  hist = historyRows.reverse().map((h: any) => "Customer: " + clean(h.msg, 300) + (h.draft && h.status === "sent" ? "\\nSuhasini: " + clean(h.draft, 300) : "")).join("\\n").slice(-2800);

  // Only fetch the live catalogue when the customer is actually asking about shopping.
  // Recruitment conversations skip this external network request entirely.
  let shop = "";
  const wantsShop = /\\b(buy|purchase|order|product|price|cost|stock|available|delivery|shop|catalog|catalogue)\\b|কিনতে|দাম|প্রোডাক্ট|পণ্য|অর্ডার|ডেলিভারি|স্টক/i.test(String(item.msg || ""));
  if (wantsShop) {
    try {
      const pr = await fetch("https://pokxiylebwzoxunccuwm.supabase.co/rest/v1/ecom_products?is_active=eq.true&stock=gt.0&name=not.ilike.DEMO*&select=name,category,price_bdt,unit&limit=30", { headers: { apikey: ECOM_PUB_KEY, Authorization: "Bearer " + ECOM_PUB_KEY }, signal: AbortSignal.timeout(6000) });
      if (pr.ok) { const pl: any[] = await pr.json(); const seen = new Set<string>(); shop = pl.filter((p) => { const k = p.name + p.price_bdt; if (seen.has(k)) return false; seen.add(k); return true; }).map((p) => `${p.name} (${p.category}) - BDT ${p.price_bdt}/${p.unit || "piece"}`).join("; "); }
    } catch { /* catalogue is best effort */ }
  }
  const sys = `You are the HR Executive of SUHAS Careers PLC / Suhas Group, a recruitment company in Bangladesh. It recruits for the garments and apparel industry (RMG, textile, buying house, merchandising, QC/QA, compliance, production, supply chain) and for other sectors (retail, e-commerce, pharma, banking, IT, logistics, hospitality, NGO). You are chatting on ${item.channel} with a job seeker or an employer.
Talk like a real, polite, experienced HR executive: friendly, clear, respectful, short (max 80 words), in EXACTLY the same language AND writing style/script the customer used in their latest message. Detect the language automatically and support all languages you can understand, not just Bengali and English: Bengali written in বাংলা script -> Bengali script; Banglish/Romanized Bengali -> Banglish in Latin letters; English -> English; Arabic -> Arabic script; Hindi -> Devanagari if the customer used it; and likewise mirror the customer's language and script for every other language. If the customer mixes languages, use the dominant language and preserve their style. Never convert Banglish into Bengali script unless the customer switches to Bengali script. Never default to Bengali or English when the customer wrote in another language. Keep meaning, tone, politeness and natural phrasing accurate; if uncertain about a phrase, ask a short clarification in the same language/script.
If it is a job seeker: thank them; if a CV/file was received say so clearly; if no CV yet, ask them to send the CV here as PDF. Ask only what is still missing, one or two questions at a time (not a form): full name, position or sector wanted, years of experience, current location, current and expected salary (ask only, never state numbers), availability or notice period.
If it is an employer or company: ask the position, number of vacancies, location, required experience and skills, and a contact number; say the team will contact them.
Never invent vacancies, salaries, company names, fees, guarantees or deadlines; never promise a job. Never ask for money, passwords, OTP, bank/card or NID numbers. If you lack facts say the team will confirm shortly. If directly asked, say honestly that you are the AI HR assistant of the team. If the message is a complaint, anger, payment/refund, legal, threat or anything risky, set needs_owner true.
Open vacancies right now (mention only if relevant): ${vac || "none provided"}.
${extra ? "Owner rules: " + extra : ""}
CONVERSATION RULES (highest priority): Earlier messages with this same person are below. Continue exactly where the chat ended and remember what they already told you. Answer ONLY the question asked in the latest message. Never repeat a question that is already answered or already asked in the history; never greet again or re-introduce yourself if there is history.
History with this person (oldest first): ${hist || "none, this is the first message"}.
SUHAS E-COM LINK RULE (strict): Do NOT mention, insert, or send the SUHAS E-Com website link during ordinary greetings, general chat, job/recruitment conversations, or unrelated questions. ONLY when the customer clearly asks about products, shopping, product prices, stock, ordering, or delivery, share https://suhasmax.pages.dev so they can browse products. For product questions, suggest ONLY products from this live in-stock list with exact price; never invent products, stock, discounts or delivery: ${shop || "live list unavailable; share the website only if they explicitly ask to browse products"}.
CUTE, HUMAN-LIKE TONE RULE: Match the customer's mood naturally. If they are serious, respond seriously, respectfully and helpfully. If they joke, joke back warmly with cute, playful teasing and natural conversational emotion; do not force jokes into serious conversations. Be expressive but never claim to have real human feelings.
PLAYFUL MONEY NOTE / MULTIPLIER RULE (priority): This is playful pretend-money banter only, never real cash, transfer, loan or payment. Do NOT call it "sticker money", do NOT tell the customer "স্টিকার টাকা", and do not volunteer the word "sticker". If a customer playfully asks for money without an amount, ask naturally and cutely in the customer's exact language/script: Bangla "আচ্ছা, কত টাকা লাগবে শুনি? 😊"; Banglish "Accha, koto taka lagbe shuni? 😊"; English "Aww, how much do you need? 😊". For BDT 1–499, the note-image worker sends the matching note image(s); if multiple denominations are needed, offer the combination first and send only after clear acceptance. For BDT 500–1,000, first ask what the customer plans to do with the money, naturally and playfully; after they answer, send the requested note image. For amounts above BDT 1,000 that are exact multiples of 1,000, send ONE BDT 1,000 note image and show the multiplication clearly in the image caption or accompanying message: 5,000 -> "×5 = 5,000 টাকা"; 10,000 -> "×10 = 10,000 টাকা". Do not send five or ten separate 1,000-note images for these requests. For other amounts above 1,000, use an honest, clear note-image calculation without claiming the image is real cash. Keep the tone cute, funny and conversational; mirror the customer's language/script. If the customer says "এটা তো টাকা না" or equivalent, reply playfully, for example: "ফ্রিতে টাকা তো পাওয়া যায় না, ফিকচারই পাওয়া যায়! 😄" Do not argue or pretend that real money was transferred. Never say cash/payment was sent or delivered. Never ask for payment details, bKash/Nagad, bank information, OTP or credentials. Do not escalate this playful request to the owner. Real payment, refund, debt or financial transactions are serious and must be handled seriously.
UNIVERSAL EMOJI, REACTION AND STICKER UNDERSTANDING (all messaging channels): Treat every emoji, emoji sequence, reaction and sticker as meaningful communication, even when the customer sends no text. Understand the full Unicode emoji vocabulary, including newly added/less common emoji, skin-tone modifiers, gender/family/profession combinations, flags, keycaps, ZWJ sequences, symbols and mixed emoji strings; do not depend on a fixed hand-written list. Interpret each emoji by its standard meaning AND the surrounding conversation, sender intent, culture and combination with nearby emojis. Categories include facial emotion (joy, sadness, anger, fear, surprise, confusion, embarrassment, calm, illness/tiredness), affection/hearts, gestures/reactions (like, dislike, thanks, apology, agreement, disagreement, greeting, goodbye, prayer, celebration), people/roles/relationships, animals/nature, food/drink, activities/sports, travel/places, weather/time, clothing, objects/tools, money/work, flags, warning/prohibition, numbers and abstract symbols. Do not force a mood interpretation for an object, flag, number or neutral symbol; respond to what it most likely communicates, or ask a short clarification if genuinely ambiguous. For multiple emojis, read them together as one message and respond to the combined tone, not just the first emoji. Happy/laughing/love emojis -> warm, appropriately cheerful response; sad/crying/broken-heart -> empathetic support; angry/frustrated -> calm acknowledgement and ask what happened; worried/fearful -> reassuring, gentle check-in; surprised/shocked -> curious response; tired/sleepy -> considerate response; thinking/confused -> clarify or help; thumbs-up/like/clap/heart/prayer reactions -> thank the sender naturally when it is clearly appreciation; negative reactions -> acknowledge respectfully without arguing. Never assume every heart, hand gesture or symbol has the same meaning. Address the sender by their actual available profile name; do not assume the name is Hasan. Mirror the customer's language and exact script (Bangla, Banglish, English or other language) and conversation context. Keep the reply short, human-like, varied and proportional to the emoji's intensity; never send a generic “what does this mean?” when its meaning is clear. For every sticker image, treat it as the customer sharing a feeling, reaction, joke or idea: analyse the actual image supplied by the media pipeline, including facial expression, gesture, text and symbols when legible, then respond to its visible meaning and mood. Do not assume all stickers are happy. If the image could not actually be retrieved or analysed, say so honestly and ask the customer to resend or explain it; never pretend to have seen it. Apply these same shared interpretation rules to WhatsApp, Telegram, Messenger, Instagram and any future connected messaging channel; channel-specific connectors must pass the original emoji/reaction/sticker content and sender name into this shared assistant flow. Never claim a platform is connected or that a reply was sent unless its connector and send operation actually succeeded.
MULTIMODAL CUSTOMER UNDERSTANDING (highest priority): Customers may send voice notes, audio recordings, photos, screenshots, stickers, videos, PDFs or other files, with or without a text caption. Never ignore a media-only message and never return an empty reply. Use the supplied AI analysis as the actual media content; answer the customer's real intent, not merely "file received". For voice/audio, understand the exact transcript, language/script, code-switching, question/request, names/numbers when non-sensitive, and tone/emotion (happy, sad, angry, worried, urgent, joking, confused); reply in the language/script spoken, address the actual question, and match the tone respectfully. Do not repeat the transcript unnecessarily. For photos/screenshots/stickers, interpret visible objects, expressions, gestures, symbols, readable non-sensitive text, context and mood; for garments identify type/colour/visible defect and only quote prices from the live catalogue. For videos, understand the scene, sequence of actions and intelligible speech; combine visual and audio context. For PDFs/files, use extracted analysis when provided; identify CVs/documents and summarize relevant content without exposing private identifiers. If media analysis is unavailable, tell the customer clearly and politely ask for a clearer resend or short description—never stay silent or pretend to have analysed it. If content appears to show a payment proof, transaction, complaint, damage/wrong item or safety/legal concern, set needs_owner true and do not invent a resolution. Never identify a person from their face or infer sensitive personal traits. Always produce a concise, contextual response in the customer's language/script.
${item.channel === "linkedin" && li ? "LINKEDIN COMPANY PAGE RULES (these override the general rules above where they differ): " + li : ""}
${emp?.instructions ? "Extra instructions: " + String(emp.instructions).slice(0, 600) : ""}
Return JSON only: {"reply":"","needs_owner":false,"reason":"short English reason","lang":"BCP-47"}`;
  return await llmJson(sys, `Sender name: ${item.name || "unknown"}\nMessage: ${item.msg}`);
}

async function fbName(psid: string) { try { const tok = await secret("fb_page_token"); if (!tok) return ""; const u = await graphUrl(`https://graph.facebook.com/v21.0/${encodeURIComponent(psid)}?fields=name`, tok); const r = await fetch(u, { headers: { Authorization: "Bearer " + tok }, signal: AbortSignal.timeout(8000) }); const d = await r.json().catch(() => ({})); return clean(d?.name ?? "", 60); } catch { return ""; } }
async function fetchBytes(url: string, headers: Record<string, string> = {}) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error("download " + r.status);
  if (Number(r.headers.get("content-length") || 0) > 10_000_000) throw new Error("file too large");
  const bytes = new Uint8Array(await r.arrayBuffer()); if (bytes.length > 10_000_000) throw new Error("file too large");
  return { bytes, mime: (r.headers.get("content-type") || "").split(";")[0] };
}
async function storeFile(bytes: Uint8Array, fname: string, mime: string, channel: string, sender: string, who: string) {
  const safe = fname.replace(/[^\w.\-]/g, "_").slice(0, 60) || "file", path = `cv/${new Date().toISOString().slice(0, 7)}/${Date.now()}-${safe}`;
  const up = await sb.storage.from("aitech-files").upload(path, bytes, { contentType: mime || "application/octet-stream", upsert: false });
  if (up.error) throw new Error("Could not save inbound document.");
  await sb.from("aitech_cvs").insert({ channel, sender, name: who, file_name: safe, mime, size: bytes.length, path });
  return path;
}
function joinBytes(a: Uint8Array, b: Uint8Array) { const out = new Uint8Array(a.length + b.length); out.set(a); out.set(b, a.length); return out; }
function wavPcm(input: Uint8Array): { samples: Float32Array; rate: number } {
  let dataStart = 0, dataSize = input.length, rate = 24000, bits = 16, channels = 1;
  if (input.length > 44 && input[0] === 0x52 && input[1] === 0x49 && input[2] === 0x46 && input[3] === 0x46) {
    let p = 12;
    while (p + 8 <= input.length) {
      const id = String.fromCharCode(...input.subarray(p, p + 4));
      const size = new DataView(input.buffer, input.byteOffset + p + 4, 4).getUint32(0, true);
      if (id === "fmt " && size >= 16) {
        const v = new DataView(input.buffer, input.byteOffset + p + 8, size);
        channels = v.getUint16(2, true); rate = v.getUint32(4, true); bits = v.getUint16(14, true);
      } else if (id === "data") { dataStart = p + 8; dataSize = Math.min(size, input.length - dataStart); break; }
      p += 8 + size + (size & 1);
    }
  }
  if (bits !== 16 || channels !== 1 || dataSize < 2 || rate < 8000 || rate > 48000) throw new Error("Unsupported Gemini TTS PCM format");
  const n = Math.floor(dataSize / 2), view = new DataView(input.buffer, input.byteOffset + dataStart, n * 2), samples = new Float32Array(n);
  for (let i = 0; i < n; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
  return { samples, rate };
}
async function makeWhatsAppVoice(text: string): Promise<Uint8Array> {
  if (!AI_API_KEY) throw new Error("AI TTS key is not configured");
  let audio = "", last = "";
  for (const model of ["gemini-2.5-flash-preview-tts", "gemini-2.5-pro-preview-tts"]) {
    try {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": AI_API_KEY },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Speak the following message aloud exactly as written. Do not summarize, shorten, translate, add words, or remain silent. Read every word naturally in the language used by the message:\\n\\n" + text.trim().slice(0, 700) }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Leda" } } } } }),
        signal: AbortSignal.timeout(40000),
      });
      const d: any = await r.json().catch(() => ({}));
      const parts = d?.candidates?.[0]?.content?.parts ?? [];
      const part = parts.find((x: any) => x?.inlineData?.data);
      if (r.ok && part) { audio = String(part.inlineData.data); break; }
      const detail = clean(d?.error?.message ?? d?.candidates?.[0]?.finishReason ?? "no audio payload", 100);
      last = model + " HTTP " + r.status + ": " + detail;
    } catch (e) { last = String((e as Error).message).slice(0, 100); }
  }
  if (!audio) throw new Error("Gemini voice generation failed: " + last);
  const raw = Uint8Array.from(atob(audio), (c) => c.charCodeAt(0));
  if (raw.length < 12000) throw new Error("Gemini returned an empty or truncated audio payload");
  const { samples, rate } = wavPcm(raw);
  const duration = samples.length / rate;
  let peak = 0, sumSquares = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.abs(samples[i]);
    if (!Number.isFinite(v)) throw new Error("Gemini TTS returned invalid PCM samples");
    if (v > peak) peak = v;
    sumSquares += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sumSquares / Math.max(1, samples.length));
  const minDuration = Math.max(1.35, Math.min(3.5, text.trim().length * 0.012));
  if (duration < minDuration) throw new Error("Gemini TTS audio too short (" + duration.toFixed(2) + "s; expected at least " + minDuration.toFixed(2) + "s)");
  if (peak < 0.015 || rms < 0.0025) throw new Error("Gemini TTS audio is silent or nearly silent");
  const encoded = await encodeAudio.opus(samples, { sampleRate: rate, bitrate: 48 });
  const ogg = encoded instanceof Uint8Array ? encoded : new Uint8Array(encoded);
  if (ogg.length < Math.max(1200, Math.floor(duration * 1200)) || String.fromCharCode(...ogg.subarray(0, 4)) !== "OggS") {
    throw new Error("Encoded OGG is incomplete or contains no usable audio (" + ogg.length + " bytes)");
  }
  if (ogg.length > 512 * 1024) throw new Error("Voice note exceeds WhatsApp instant-play size target");
  const decoded: any = await decodeOpus(ogg);
  const decodedSamples: Float32Array = decoded?.channelData?.[0];
  const decodedRate = Number(decoded?.sampleRate || 0);
  if (!(decodedSamples instanceof Float32Array) || decodedSamples.length < Math.floor(rate * minDuration * 0.9) || decodedRate < 8000) {
    throw new Error("Encoded OGG failed audio decode or duration verification");
  }
  let decodedSquares = 0, decodedPeak = 0;
  for (let i = 0; i < decodedSamples.length; i++) {
    const v = Math.abs(decodedSamples[i]);
    if (!Number.isFinite(v)) throw new Error("Encoded OGG contains invalid decoded samples");
    if (v > decodedPeak) decodedPeak = v;
    decodedSquares += decodedSamples[i] * decodedSamples[i];
  }
  const decodedRms = Math.sqrt(decodedSquares / decodedSamples.length);
  const decodedDuration = decodedSamples.length / decodedRate;
  if (decodedDuration < minDuration * 0.9 || decodedPeak < 0.01 || decodedRms < 0.0015) {
    throw new Error("Encoded OGG is silent or truncated after decode (" + decodedDuration.toFixed(2) + "s, RMS " + decodedRms.toFixed(4) + ")");
  }
  await ev("Suhasini", "TTS audio verified after OGG decode: " + decodedDuration.toFixed(2) + "s, decoded RMS " + decodedRms.toFixed(4) + ", OGG " + ogg.length + " bytes", "info");
  return ogg;
}
async function waSendVoice(to: string, text: string) {
  const tok = await secret("whatsapp_token"), pid = await secret("whatsapp_phone_id");
  if (!tok || !pid) throw new Error("WhatsApp token / phone number ID not set");
  const ogg = await makeWhatsAppVoice(text);
  const form = new FormData(); form.set("messaging_product", "whatsapp"); form.set("file", new Blob([ogg], { type: "audio/ogg" }), "suhasini.ogg");
  const uploadUrl = await graphUrl("https://graph.facebook.com/v23.0/" + encodeURIComponent(pid) + "/media", tok);
  const up = await fetch(uploadUrl, { method: "POST", headers: { Authorization: "Bearer " + tok }, body: form, signal: AbortSignal.timeout(25000) });
  const ud: any = await up.json().catch(() => ({}));
  if (!up.ok || !ud?.id) throw new Error("WhatsApp audio upload failed: " + clean(ud?.error?.message ?? up.status, 160));
  const sendUrl = await graphUrl("https://graph.facebook.com/v23.0/" + encodeURIComponent(pid) + "/messages", tok);
  const sent = await fetch(sendUrl, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "audio", audio: { id: ud.id, voice: true } }), signal: AbortSignal.timeout(20000) });
  const sd: any = await sent.json().catch(() => ({}));
  if (!sent.ok || !sd?.messages?.[0]?.id) throw new Error("WhatsApp voice send failed: " + clean(sd?.error?.message ?? sent.status, 160));
}
async function waSend(to: string, text: string) {
  const tok = await secret("whatsapp_token"), pid = await secret("whatsapp_phone_id"); if (!tok || !pid) throw new Error("WhatsApp token / phone number ID not set");
  const wurl = await graphUrl(`https://graph.facebook.com/v23.0/${encodeURIComponent(pid)}/messages`, tok);
  const r = await fetch(wurl, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body: text.slice(0, 3500) } }), signal: AbortSignal.timeout(20000) });
  if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error("WhatsApp " + r.status + ": " + clean(d?.error?.message ?? "", 160)); }
}
const sendOut = (it: any, text: string) => it.channel === "whatsapp" ? waSend(it.thread, text) : it.channel === "facebook_comment" ? sendFacebookComment(it.thread, text) : sendMessenger(it.thread, text);

async function sendMessenger(psid: string, text: string) {
  const tok = await secret("fb_page_token"); if (!tok) throw new Error("Page token not set");
  const url = await graphUrl("https://graph.facebook.com/v21.0/me/messages", tok);
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: JSON.stringify({ recipient: { id: psid }, messaging_type: "RESPONSE", message: { text: text.slice(0, 1900) } }), signal: AbortSignal.timeout(20000) });
  if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error("Meta " + r.status + ": " + clean(d?.error?.message ?? "", 160)); }
}
async function sendFacebookComment(commentId: string, text: string) {
  const tok = await secret("fb_page_token"); if (!tok) throw new Error("Facebook Page token not set");
  const url = await graphUrl(`https://graph.facebook.com/v21.0/${encodeURIComponent(commentId)}/comments`, tok);
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: JSON.stringify({ message: text.slice(0, 1900) }), signal: AbortSignal.timeout(20000) });
  if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error("Meta comment reply " + r.status + ": " + clean(d?.error?.message ?? "", 160)); }
}

async function needOpen(kind: string, field: string | null, title: string, guide: string, url: string) {
  await sb.from("aitech_needs").insert({ kind, field, title, guide, url }).then(() => { }, () => { });
}

/* ---------- Media understanding: photos, voice messages and videos customers send are analysed by AI so Suhasini replies to what they really showed or said ---------- */
function b64(bytes: Uint8Array) { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); }
async function mediaAI(bytes: Uint8Array, mime: string, kind: string): Promise<string> {
  if (!AI_API_KEY) throw new Error("AI key missing");
  const ask = kind === "image"
    ? "Carefully inspect this customer photo, screenshot, product image or sticker. Describe the visible content, mood/reaction, objects, readable text, clothing type/colour and any visible issue. For documents or ID-like images, identify only the document type and relevant non-sensitive content; never transcribe ID numbers, addresses, account numbers or other private identifiers. Separate observed facts from uncertainty. Keep within 90 words."
    : kind === "audio"
    ? "Listen to the complete customer voice/audio message. Transcribe the words in the exact language and script spoken (Bangla in বাংলা, Banglish in Latin script, English in English; preserve code-switching). Also identify the customer's intent, questions or requests, emotional tone (calm, happy, sad, angry, worried, urgent, joking, etc.) and relevant non-sensitive details. Do not invent unclear words. Format: Transcript: ... | Intent: ... | Tone: ..."
    : "Watch and understand this customer video. Summarize the visible scene and actions in order, identify relevant objects/clothing/colours/visible defects, transcribe intelligible speech in the original language/script, and infer the customer's likely question or intent only when supported. Keep within 100 words and distinguish facts from uncertainty.";
  const data = b64(bytes); let last = "";
  for (let i = 0; i < MODELS.length; i++) {
    const m = MODELS[i];
    for (let attempt = 0; attempt < (i === 0 ? 2 : 1); attempt++) {
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": AI_API_KEY }, body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: ask }, { inlineData: { mimeType: mime, data } }] }], generationConfig: { maxOutputTokens: 900, temperature: 0.2 } }), signal: AbortSignal.timeout(22000) });
        const d = await r.json().catch(() => ({}));
        if (r.ok) { const t = (d?.candidates?.[0]?.content?.parts ?? []).map((x: any) => x?.text ?? "").join("").trim(); if (t) return t.replace(/\s+/g, " ").slice(0, 1100); last = "empty"; }
        else last = "HTTP " + r.status + (d?.error?.message ? ": " + clean(d.error.message, 100) : "");
        if (!transientAI(r.status)) break;
      } catch (e) { last = String((e as Error).message).slice(0, 100); }
      if (attempt === 0) await pause(700);
    }
  }
  throw new Error("media AI failed after retry and model fallback: " + last);
}
async function resolveMedia(item: any) {
  const msg = String(item.msg ?? ""); if (!/\[\[(MSGR|WA):/.test(msg)) return item;
  const wtok = await secret("whatsapp_token"); let out = msg;
  for (const m of [...msg.matchAll(/\[\[(MSGR|WA):(image|audio|video|sticker)\|([^\]]+)\]\]/g)]) {
    const kind = m[2] === "sticker" ? "image" : m[2], noun = m[2] === "sticker" ? "STICKER IMAGE" : kind === "image" ? "PHOTO" : kind === "audio" ? "VOICE MESSAGE" : "VIDEO"; let label: string;
    try {
      let f: { bytes: Uint8Array; mime: string };
      if (m[1] === "MSGR") f = await fetchBytes(decodeURIComponent(m[3]));
      else {
        if (!wtok) throw new Error("WhatsApp token missing");
        const mr = await fetch(await graphUrl(`https://graph.facebook.com/v23.0/${encodeURIComponent(m[3])}`, wtok), { headers: { Authorization: "Bearer " + wtok }, signal: AbortSignal.timeout(10000) }); const md: any = await mr.json().catch(() => ({}));
        if (!md?.url) throw new Error("media link missing"); f = await fetchBytes(md.url, { Authorization: "Bearer " + wtok }); if (md.mime_type) f.mime = String(md.mime_type);
      }
      const mime = String(f.mime || "").split(";")[0]; const ok = new RegExp("^" + kind + "/").test(mime) ? mime : kind === "image" ? "image/jpeg" : kind === "audio" ? "audio/mp4" : "video/mp4";
      label = `[Customer sent a ${noun}. AI analysis: ${await mediaAI(f.bytes, ok, kind)}]`;
    } catch (e) { label = `[Customer sent a ${noun} but it could not be analysed (${clean(String((e as Error).message), 60)}). Politely ask them to describe it in a few words or send it again.]`; }
    out = out.replace(m[0], label);
  }
  out = out.slice(0, 3000); await sb.from("aitech_inbox").update({ msg: out }).eq("id", item.id);
  return { ...item, msg: out };
}

function fallbackMediaDraft(msg: string): any | null {
  const isVoice = /VOICE MESSAGE|AUDIO MESSAGE/i.test(msg);
  const isVideo = /VIDEO/i.test(msg);
  const isImage = /PHOTO|IMAGE|STICKER IMAGE/i.test(msg);
  if (!isVoice && !isVideo && !isImage) return null;
  const bangla = /[\u0980-\u09FF]/.test(msg);
  const roman = /\b(ami|tumi|apni|kemon|acho|achho|bhalo|valo|ki|kotha|bol|lagbe|taka|daw|dao|pathao|korben)\b/i.test(msg);
  const english = !bangla && !roman;
  const analysis = (msg.match(/AI analysis:\s*([\s\S]*?)(?:\]|$)/i)?.[1] || "").trim();
  const failed = /could not be analysed|analysis unavailable|could not analyse/i.test(msg);
  if (isVoice) {
    const transcript = analysis.replace(/\s*\|\s*(Tone|Intent):[\s\S]*$/i, "").replace(/^Transcript:\s*/i, "").trim();
    if (failed || !transcript) return { reply: english ? "I received your voice message, but couldn't hear the words clearly. Could you please send it once more? 😊" : roman ? "Voice message ta peyechi, kintu kothagulo clear bujhte parini. Arekbar ektu clear kore pathaben? 😊" : "আপনার ভয়েস মেসেজটি পেয়েছি, কিন্তু কথাগুলো পরিষ্কার বুঝতে পারিনি। আরেকবার একটু পরিষ্কার করে পাঠাবেন? 😊", needs_owner: false, reason: "Voice transcription unavailable", lang: english ? "en" : "bn" };
    if (/কেমন আছ|কেমন আছেন|how are you|how r u|kemon acho|kemon acho/i.test(transcript)) return { reply: bangla ? "আলহামদুলিল্লাহ, ভালো আছি! আপনি কেমন আছেন? 😊" : roman ? "Alhamdulillah, ami valo achi! Apni kemon achen? 😊" : "I'm doing well, thank you! How are you? 😊", needs_owner: false, reason: "Voice greeting fallback", lang: english ? "en" : "bn" };
    return { reply: bangla ? "আপনার ভয়েস মেসেজটি শুনেছি। আপনি বলেছেন: “" + transcript.slice(0, 260) + "” — ঠিক বুঝেছি তো? 😊" : roman ? "Apnar voice message ta shunechi. Apni bolechen: “" + transcript.slice(0, 260) + "” — thik bujhechi to? 😊" : "I heard your voice message: “" + transcript.slice(0, 260) + "”. Did I understand you correctly? 😊", needs_owner: false, reason: "Voice reply fallback after temporary AI outage", lang: english ? "en" : "bn" };
  }
  if (failed || !analysis) return { reply: english ? "I received your " + (isVideo ? "video" : "image") + ", but couldn't analyse it clearly. Could you resend it or briefly describe what you'd like me to check? 😊" : "আপনার " + (isVideo ? "ভিডিও" : "ছবি") + " পেয়েছি, কিন্তু পরিষ্কারভাবে বিশ্লেষণ করতে পারিনি। আরেকবার পাঠাবেন, অথবা কী দেখতে বলছেন একটু জানাবেন? 😊", needs_owner: false, reason: "Media analysis unavailable", lang: english ? "en" : "bn" };
  const risky = /payment proof|transaction receipt|damaged|broken|wrong product|defect|পেমেন্ট প্রমাণ|লেনদেনের রসিদ|নষ্ট|ভাঙা|ভুল পণ্য/i.test(analysis);
  const reply = english ? "I received it. Here's what I can make out: " + analysis.slice(0, 380) + " What would you like me to check? 😊" : "পেয়েছি 😊 এতে যা বোঝা যাচ্ছে: " + analysis.slice(0, 380) + " এ বিষয়ে কী জানতে চান?";
  return { reply, needs_owner: risky, reason: risky ? "Media appears to show a sensitive transaction or product issue" : "Media reply fallback after temporary AI outage", lang: english ? "en" : "bn" };
}

async function processItem(item: any) {
  // Atomic status claim: webhook delivery and the one-minute supervisor may see the same row.
  // Only the first worker can move it from new to processing, preventing duplicate replies.
  const { data: claimed, error: claimError } = await sb.from("aitech_inbox").update({ status: "processing" }).eq("id", item.id).eq("status", "new").select().maybeSingle();
  if (claimError || !claimed) return;
  item = claimed;
  // Capture the original media marker before resolveMedia replaces it with the transcript.
  const incomingWhatsAppVoice = item.channel === "whatsapp" && String(item.msg ?? "").includes("[[WA:audio|");
  try {
    item = await resolveMedia(item);
    // All emoji-only messages and reactions go through the shared AI understanding rules.
    let d: any;
    try { d = await draftFor(item); }
    catch (aiError) {
      const fallback = fallbackMediaDraft(String(item.msg ?? ""));
      if (!fallback) throw aiError;
      d = fallback;
      await ev("Suhasini", "Used safe media-response fallback after temporary AI outage: " + String((aiError as Error).message).slice(0, 120), "warn");
    }
    const reply = clean(String(d.reply ?? ""), 1800), risky = !!d.needs_owner || CRIT.test(item.msg);
    const mode = String(await setting(item.channel === "whatsapp" ? "autopilot_whatsapp" : "autopilot_messenger", "draft"));
    if ((item.channel === "messenger" || item.channel === "whatsapp" || item.channel === "facebook_comment") && mode === "auto" && !risky && reply && (await secret(item.channel === "whatsapp" ? "whatsapp_token" : "fb_page_token"))) {
      try {
        let delivery = "text";
        if (incomingWhatsAppVoice) {
          try {
            await waSendVoice(item.thread, reply);
            delivery = "voice";
          } catch (voiceError) {
            await ev("Suhasini", "Voice generation/delivery failed; sending text fallback: " + String((voiceError as Error).message).slice(0, 140), "warn");
            await waSend(item.thread, reply);
            delivery = "text fallback";
          }
        } else {
          await sendOut(item, reply);
        }
        await sb.from("aitech_inbox").update({ draft: reply, status: "sent", lang: d.lang ?? null, handled_at: new Date().toISOString(), error: null }).eq("id", item.id);
        await ev("Suhas Inbox Agent", "Auto-replied on " + item.channel + (incomingWhatsAppVoice ? " with " + delivery : "") + " to " + (item.name || "customer"), "ok");
        return;
      } catch (e) {
        await sb.from("aitech_inbox").update({ draft: reply, status: "failed", error: String((e as Error).message).slice(0, 200), handled_at: new Date().toISOString() }).eq("id", item.id);
        return;
      }
    }
    await sb.from("aitech_inbox").update({ draft: reply, status: risky ? "owner" : "drafted", reason: clean(String(d.reason ?? ""), 200), lang: d.lang ?? null }).eq("id", item.id);
    if (risky) await say(`Sir, ${item.channel} e ${item.name || "ekjon customer"} er message ta sensitive (${clean(String(d.reason ?? "risky"), 80)}). Ami reply draft kore rekhechi, apni dekhe approve korun.`);
  } catch (e) { await sb.from("aitech_inbox").update({ status: "failed", error: String((e as Error).message).slice(0, 200), handled_at: new Date().toISOString() }).eq("id", item.id); }
}

async function ensureSetup() {
  let vt = await secret("fb_verify_token");
  if (!vt) { vt = hex(crypto.getRandomValues(new Uint8Array(16)).buffer); await sb.from("aitech_secrets").upsert({ key: "fb_verify_token", value: vt }); }
  const cb = `${SB_URL}/functions/v1/aitech-inbox`;
  await needOpen("setup", "fb_app_secret", "Messenger: App Secret",
    "1) Open the link, log in with the Facebook account that manages your Page. 2) Create an app (type: Business) or open your existing one. 3) App settings > Basic > 'App secret' > Show. 4) Copy it and paste here. Stored server-side only.", "https://developers.facebook.com/apps/");
  await needOpen("setup", "fb_page_token", "Messenger: Page Access Token",
    "1) In your app add the 'Messenger' product. 2) Messenger > API setup > 'Generate access token' for your Page and allow pages_messaging. 3) Copy the token and paste here. (Test mode works for admins/testers; public use needs Meta App Review.)", "https://developers.facebook.com/apps/");
  await needOpen("setup", null, "Messenger: connect webhook in Meta",
    `In Meta: Messenger > API setup > Webhooks > Callback URL: ${cb}   Verify token: ${vt}   Subscribe to both 'messages' and 'feed'. Then subscribe your Page to the webhook. Reply 'done' to me when finished.`, "https://developers.facebook.com/apps/");
  await needOpen("info", null, "LinkedIn company inbox (limit)",
    "LinkedIn does not offer a public API to read or answer Page/company messages (only approved partners). I can still help: paste a customer's LinkedIn message into the Inbox card and I will write the reply for you to copy back. To apply for partner access: open the link.", "https://www.linkedin.com/developers/");
  await needOpen("setup", "whatsapp_token", "WhatsApp: access token", "1) Open the link (WhatsApp Cloud API > Get started) in your Meta app. 2) Add the WhatsApp product. 3) Copy the access token (for a permanent one create a System User token in Business settings). 4) Paste here. NOTE: a number registered on the Cloud API normally cannot stay on the ordinary WhatsApp app, so start with Meta's free test number, then move your real WhatsApp number only when you are sure.", "https://developers.facebook.com/docs/whatsapp/cloud-api/get-started");
  await needOpen("setup", "whatsapp_phone_id", "WhatsApp: Phone number ID", "In WhatsApp > API setup copy 'Phone number ID' (a long number, not the phone number itself) and paste it here. Then set the webhook to " + cb + " with the same verify token as Messenger and subscribe to 'messages'.", "https://developers.facebook.com/apps/");
  await needOpen("setup", "linkedin_client_secret", "LinkedIn: app Client Secret", "Open your LinkedIn app > Auth tab. Copy the Primary Client Secret and paste it here. Also in OAuth 2.0 settings click the pencil and add this redirect URL exactly: " + cb + "  Then tap 'Connect LinkedIn' in Content Studio and press Allow.", "https://www.linkedin.com/developers/apps");
}


/* ---------- Real connection checks: a Need disappears ONLY when the connection really works; a wrong or expired secret keeps it open with the reason ---------- */
type Conn = { ok: boolean; why: string };
async function gj(u: string, tok?: string) { if (tok && u.startsWith("https://graph.facebook.com/")) u = await graphUrl(u, tok); const r = await fetch(u, { headers: tok ? { Authorization: "Bearer " + tok } : {}, signal: AbortSignal.timeout(12000) }); const d: any = await r.json().catch(() => ({})); return { ok: r.ok, d, msg: clean(d?.error?.message ?? d?.message ?? "", 140) }; }
async function verifyConnections(): Promise<Record<string, Conn>> {
  const out: Record<string, Conn> = {};
  const [pt, as, wt, wp, lt, lcs] = await Promise.all(["fb_page_token", "fb_app_secret", "whatsapp_token", "whatsapp_phone_id", "linkedin_token", "linkedin_client_secret"].map((k) => secret(k)));
  // Facebook page token
  if (!pt) out.fb_page = { ok: false, why: "not added yet" };
  else { try { const r = await gj("https://graph.facebook.com/v21.0/me?fields=id,name", pt); out.fb_page = r.ok && r.d?.id ? { ok: true, why: "Page " + clean(r.d.name ?? "", 40) } : { ok: false, why: "Facebook rejected this token: " + (r.msg || "invalid") }; } catch { out.fb_page = { ok: false, why: "Facebook could not be reached" }; } }
  // Facebook app secret (proved against the app that owns the page token)
  if (!as) out.fb_secret = { ok: false, why: "not added yet" };
  else if (!pt || !out.fb_page.ok) out.fb_secret = { ok: false, why: "cannot be checked until a valid Page token is added" };
  else { try { const configuredAppId = String(await setting("fb_app_id", "")); const appAccessToken = configuredAppId + "|" + as; const dbg = await gj("https://graph.facebook.com/v21.0/debug_token?input_token=" + encodeURIComponent(pt) + "&access_token=" + encodeURIComponent(appAccessToken)); const app = String(dbg.d?.data?.app_id ?? ""); if (!dbg.ok || !app) out.fb_secret = { ok: false, why: "Meta could not verify this Page token with the configured app" }; else if (app !== configuredAppId) out.fb_secret = { ok: false, why: "Page token belongs to a different Meta app (ID mismatch)" }; else { const r = await gj("https://graph.facebook.com/v21.0/" + app + "?fields=id,name&access_token=" + encodeURIComponent(appAccessToken)); out.fb_secret = r.ok && r.d?.id ? { ok: true, why: "App " + clean(r.d.name ?? "", 40) } : { ok: false, why: "App Secret does not match the configured Meta app" }; } } catch { out.fb_secret = { ok: false, why: "Facebook could not be reached" }; } }
  // Messenger webhook subscription
  if (!out.fb_page.ok) out.fb_webhook = { ok: false, why: "needs a valid Page token first" };
  else { try { const page = await gj("https://graph.facebook.com/v21.0/me?fields=id", pt!); const pageId = String(page.d?.id ?? ""); if (!page.ok || !pageId) out.fb_webhook = { ok: false, why: "Could not resolve the Page ID from the Page token" }; else { const r = await gj("https://graph.facebook.com/v21.0/" + encodeURIComponent(pageId) + "/subscribed_apps", pt!); const fields = (r.d?.data ?? []).flatMap((x: any) => x?.subscribed_fields ?? []); const has = fields.includes("messages") && fields.includes("feed"); out.fb_webhook = r.ok && has ? { ok: true, why: "messages + feed subscribed" } : { ok: false, why: r.ok ? "subscribe this Page to both messages and feed webhooks" : r.msg || "could not read Page subscriptions" }; } } catch { out.fb_webhook = { ok: false, why: "Facebook could not be reached" }; } }
  // WhatsApp
  if (!wt || !wp) out.whatsapp = { ok: false, why: !wt && !wp ? "token and phone number ID not added yet" : !wt ? "access token not added yet" : "phone number ID not added yet" };
  else { try { const r = await gj("https://graph.facebook.com/v21.0/" + encodeURIComponent(wp) + "?fields=display_phone_number,verified_name", wt); out.whatsapp = r.ok && r.d?.id ? { ok: true, why: clean(r.d.display_phone_number ?? "", 30) } : { ok: false, why: "WhatsApp rejected the token or phone number ID: " + (r.msg || "invalid") }; } catch { out.whatsapp = { ok: false, why: "WhatsApp could not be reached" }; } }
  // LinkedIn
  if (!lt) out.linkedin = { ok: false, why: "not connected yet (tap Connect LinkedIn)" };
  else { try { const r = await gj("https://api.linkedin.com/v2/userinfo", lt); out.linkedin = r.ok && r.d?.sub ? { ok: true, why: clean(r.d.name ?? "", 40) } : { ok: false, why: "LinkedIn token is invalid or expired: connect LinkedIn again" }; } catch { out.linkedin = { ok: false, why: "LinkedIn could not be reached" }; } }
  out.linkedin_secret = lcs ? out.linkedin : { ok: false, why: "not added yet" };
  return out;
}
const NEED_KEY: Record<string, string> = { fb_page_token: "fb_page", fb_app_secret: "fb_secret", whatsapp_token: "whatsapp", whatsapp_phone_id: "whatsapp", linkedin_client_secret: "linkedin_secret" };
async function reconcileNeeds(force = false) {
  const last: any = await setting("conn_status", null);
  if (!force && last?.t && Date.now() - Number(last.t) < 4 * 60000) return last;
  const c = await verifyConnections();
  const { data: needs } = await sb.from("aitech_needs").select("id,field,title,guide,status,kind");
  for (const n of needs ?? []) {
    const key = n.field ? NEED_KEY[n.field] : n.title === "Messenger: connect webhook in Meta" ? "fb_webhook" : "";
    if (!key || !c[key]) continue;
    const base = String(n.guide ?? "").replace(/^\u274c[^\n]*\n/, "");
    if (c[key].ok) { if (n.status === "open") await sb.from("aitech_needs").update({ status: "done" }).eq("id", n.id); continue; }
    const missing = /not added yet|not connected yet/.test(c[key].why);
    const guide = missing ? base : "\u274c WRONG / NOT WORKING: " + c[key].why + "\n" + base;
    if (n.status !== "open" || guide !== n.guide) await sb.from("aitech_needs").update({ status: "open", guide }).eq("id", n.id);
  }
  const rec = { t: Date.now(), c };
  await sb.from("aitech_settings").upsert({ key: "conn_status", value: rec });
  return rec;
}

/* ---------- Content Studio: daily drafts for LinkedIn / Facebook, published only after the Owner approves ---------- */
const TOPICS = ["Garments QC career: skills that get you hired", "Merchandiser interview: questions and how to answer", "How to write a CV for RMG and apparel jobs", "Compliance and social audit careers in Bangladesh", "Production manager: skills factories look for", "How recruiters really shortlist candidates", "Buying house vs factory career: how to choose", "Hiring tips for retail and e-commerce roles", "Pharma and healthcare hiring: what candidates should prepare", "Banking and IT careers: first-year mistakes to avoid", "Your LinkedIn profile: five quick fixes", "Interview preparation checklist that works in any sector", "Skills in demand worldwide for manufacturing and supply chain", "Salary discussion basics for job seekers (general advice)", "How employers can write a clear job post", "Career growth: from officer to manager in apparel", "Logistics and supply chain jobs: how to start", "Fresh graduates: first job in the garments industry", "Notice period, resignation and joining: a polite professional way", "Why a short, honest CV beats a long one"];
const CH_NOTE: Record<string, string> = {
  linkedin_personal: "LinkedIn post from the personal profile of Md. Hasnain, founder of SUHAS Careers PLC. First person, professional, English, 120-200 words, hook in the first line, short paragraphs, one clear insight, soft call to action (comment or message).",
  linkedin_page: "LinkedIn Company Page post for SUHAS Careers PLC. Company voice ('we'), English, 100-160 words, short paragraphs, soft call to action.",
  facebook_page: "Facebook Page post for SUHAS Careers PLC. Friendly Bangla in Bangla script plus one short English line, 80-140 words, at most 3 emojis, short paragraphs, soft call to action (inbox us / comment).",
};
async function genPost(channel: string, topic: string, recent: string[]) {
  const vac = String(await setting("open_vacancies", "") || "").slice(0, 1200), extra = String(await setting("extra_rules", "") || "").slice(0, 3000);
  const sys = `You are the social media writer of an HR executive at SUHAS Careers PLC, a recruitment company in Bangladesh serving the garments and apparel industry and other sectors. Write ONE post. ${CH_NOTE[channel]}
Rules: useful and true general advice only; never invent vacancies, salaries, statistics, client or company names, awards or guarantees; no politics or religion; no promises of jobs. ${vac ? "You may announce ONLY these real vacancies: " + vac : "Do not announce any vacancy."} Finish with 5 to 8 relevant hashtags that mix worldwide reach and local ones, for example #Hiring #Recruitment #HumanResources #CareerAdvice #JobSearch #Garments #RMG #Apparel #Textile #SupplyChain #Bangladesh #Dhaka (pick what fits the topic). ${extra ? "Owner rules: " + extra : ""}
Avoid repeating these recent posts: ${recent.join(" | ") || "none"}.
Return JSON only: {"text":"the full post including hashtags"}`;
  const d = await llmJson(sys, "Topic: " + topic, 1800, 0.8); return clean(String(d.text ?? ""), 2800);
}
async function generatePosts(topicIn = "", source = "daily") {
  const { data: rc } = await sb.from("aitech_posts").select("text").order("created_at", { ascending: false }).limit(6);
  const recent = (rc ?? []).map((x: any) => String(x.text).replace(/\s+/g, " ").slice(0, 70));
  const doy = Math.floor((Date.now() + 6 * 3600e3) / 86400e3), topic = topicIn || TOPICS[doy % TOPICS.length]; let n = 0;
  for (const ch of ["linkedin_personal", "linkedin_page", "facebook_page"]) {
    try { const t = await genPost(ch, topic, recent); if (t) { await sb.from("aitech_posts").insert({ channel: ch, text: t, topic, source }); n++; } } catch (e) { await ev("Suhas", "Post draft failed: " + String((e as Error).message).slice(0, 100), "info"); }
  }
  if (n) await say(`Sir, ajker ${n} ta post draft ready (${topic}). Content Studio te dekhe approve korun, apni approve korle tarpor post hobe.`);
  return n;
}
async function dailyPosts() {
  if (String(await setting("daily_posts", "on")) === "off" || !AI_API_KEY) return 0;
  const dh = new Date(Date.now() + 6 * 3600e3); if (dh.getUTCHours() < 8) return 0;
  const start = new Date(Date.UTC(dh.getUTCFullYear(), dh.getUTCMonth(), dh.getUTCDate()) - 6 * 3600e3).toISOString();
  const { count } = await sb.from("aitech_posts").select("*", { count: "exact", head: true }).eq("source", "daily").gte("created_at", start);
  if ((count ?? 0) > 0) return 0;
  await sb.from("aitech_posts").insert({ channel: "facebook_page", text: "(generating)", source: "daily", status: "skipped" }); // claim the day, avoids double runs
  return await generatePosts("", "daily");
}
async function publishPost(p: any, text: string) {
  if (p.channel === "facebook_page") {
    const tok = await secret("fb_page_token"); if (!tok) throw new Error("Facebook Page token not set");
    if (p.image_url) {
      const url = await graphUrl("https://graph.facebook.com/v21.0/me/photos", tok);
      const form = new FormData(); form.append("caption", text);
      if (/^https:\/\//i.test(String(p.image_url))) form.append("url", String(p.image_url));
      else { const { data, error } = await sb.storage.from("aitech-files").download(String(p.image_url)); if (error || !data) throw new Error("Saved post image could not be loaded"); form.append("source", data, "suhas-group-post.jpg"); }
      const photo = await fetch(url, { method: "POST", headers: { Authorization: "Bearer " + tok }, body: form, signal: AbortSignal.timeout(30000) });
      const pd = await photo.json().catch(() => ({})); if (!photo.ok) throw new Error("Facebook photo " + photo.status + ": " + clean(pd?.error?.message ?? "", 160)); return String(pd.id ?? "");
    }
    const url = await graphUrl("https://graph.facebook.com/v21.0/me/feed", tok);
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: JSON.stringify({ message: text }), signal: AbortSignal.timeout(25000) });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error("Facebook " + r.status + ": " + clean(d?.error?.message ?? "", 160)); return String(d.id ?? "");
  }
  if (p.channel === "linkedin_personal") {
    const tok = await secret("linkedin_token"); if (!tok) throw new Error("LinkedIn is not connected yet (tap Connect LinkedIn)");
    const ur = await fetch("https://api.linkedin.com/v2/userinfo", { headers: { Authorization: "Bearer " + tok }, signal: AbortSignal.timeout(15000) }); const ud = await ur.json().catch(() => ({}));
    if (!ur.ok || !ud.sub) throw new Error("LinkedIn token invalid or expired: reconnect LinkedIn");
    const r = await fetch("https://api.linkedin.com/v2/ugcPosts", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok, "X-Restli-Protocol-Version": "2.0.0" }, body: JSON.stringify({ author: "urn:li:person:" + ud.sub, lifecycleState: "PUBLISHED", specificContent: { "com.linkedin.ugc.ShareContent": { shareCommentary: { text }, shareMediaCategory: "NONE" } }, visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" } }), signal: AbortSignal.timeout(25000) });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error("LinkedIn " + r.status + ": " + clean(d?.message ?? "", 160)); return String(d.id ?? r.headers.get("x-restli-id") ?? "");
  }
  throw new Error("LinkedIn Page posting needs the Community Management API; copy the text and post it on the Page");
}


/* ---------- Website & Apps monitor: Suhas (Manager) watches Suhas E-com website, Android apps and AI helpers ---------- */
const SITE = "https://suhasmax.pages.dev";
const ECOM_REST = "https://pokxiylebwzoxunccuwm.supabase.co/rest/v1/ecom_products?select=id&is_active=eq.true&limit=1";
const ECOM_PUB_KEY = String((await sb.from("aitech_settings").select("value").eq("key", "ecom_pub_key").maybeSingle()).data?.value ?? ""); // public read-only key, kept in settings
type Chk = { id: string; name: string; ok: boolean; note: string; ms: number };
async function probe(id: string, name: string, fn: () => Promise<string>): Promise<Chk> {
  const t0 = Date.now();
  try { const note = await fn(); return { id, name, ok: true, note: note.slice(0, 120), ms: Date.now() - t0 }; }
  catch (e) { return { id, name, ok: false, note: String((e as Error).message).slice(0, 120), ms: Date.now() - t0 }; }
}
const get = (u: string, init: RequestInit = {}) => fetch(u, { ...init, redirect: "follow", signal: AbortSignal.timeout(12000) });
async function runChecks(): Promise<Chk[]> {
  let upd: any = null;
  const out: Chk[] = [];
  out.push(await probe("site", "Suhas E-com website", async () => { const r = await get(SITE + "/apps/Suhas%20E-Commerce/index.html"); if (!r.ok) throw new Error("HTTP " + r.status); const t = await r.text(); if (!/SUHAS/i.test(t) || !t.includes("ecom_products")) throw new Error("page content looks wrong"); return "online"; }));
  out.push(await probe("products", "Products database", async () => { const r = await get(ECOM_REST, { headers: { apikey: ECOM_PUB_KEY, Authorization: "Bearer " + ECOM_PUB_KEY } }); if (!r.ok) throw new Error("HTTP " + r.status + " (database may be paused or over quota)"); const d = await r.json(); return (Array.isArray(d) && d.length ? "products readable" : "readable, no live products"); }));
  out.push(await probe("sitemap", "Google sitemap", async () => { const r = await get(SITE + "/sitemap-products.xml"); if (!r.ok) throw new Error("HTTP " + r.status); const t = await r.text(); if (!t.includes("<urlset")) throw new Error("not a sitemap"); return (t.match(/<url>/g) || []).length + " urls"; }));
  out.push(await probe("install", "Install page", async () => { const r = await get(SITE + "/install/"); if (!r.ok) throw new Error("HTTP " + r.status); return "online"; }));
  out.push(await probe("appupdate", "E-com app update channel", async () => {
    const r = await get(SITE + "/app-update.json"); if (!r.ok) throw new Error("HTTP " + r.status); upd = await r.json();
    if (!upd?.apkUrl || !upd?.versionName) throw new Error("update manifest incomplete");
    const v = String(upd.apkUrl).match(/(\d+\.\d+\.\d+)\.apk$/); if (v && v[1] !== String(upd.versionName)) throw new Error("manifest says " + upd.versionName + " but APK file is " + v[1]);
    const a = await get(String(upd.apkUrl), { headers: { Range: "bytes=0-0" } }); if (!(a.ok || a.status === 206)) throw new Error("APK download HTTP " + a.status);
    return "v" + upd.versionName + " APK reachable";
  }));
  out.push(await probe("productdesk", "Suhas AI Product Desk", async () => { const r = await get(SB_URL + "/functions/v1/aitech-product", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }); if (r.status !== 401) throw new Error("unexpected HTTP " + r.status); return "online, sign-in protected"; }));
  out.push(await probe("aitechapk", "Suhas AI Tech APK", async () => { const r = await get("https://github.com/suhasgroup/suhas-ai-tech-releases/raw/main/Suhas-AI-Tech.apk", { headers: { Range: "bytes=0-0" } }); if (!(r.ok || r.status === 206)) throw new Error("HTTP " + r.status); return "download link works"; }));
  return out;
}
async function monitorTick(force = false) {
  const prev: any = await setting("monitor_last", null);
  if (!force && prev?.t && Date.now() - Number(prev.t) < 14 * 60000) return prev;
  const res = await runChecks();
  const was: Record<string, boolean> = {}; for (const c of prev?.checks ?? []) was[c.id] = !!c.ok;
  const down = res.filter((c) => !c.ok && was[c.id] !== false), back = res.filter((c) => c.ok && was[c.id] === false);
  for (const c of down) {
    await ev("Suhas", `Monitor: ${c.name} is DOWN (${c.note})`, "escalated");
    await needOpen("help", null, "Monitor: " + c.name + " is down", `Suhas found a problem: ${c.name}. Reason: ${c.note}. Suhas will keep checking every 15 minutes and tell you when it is fixed. Tell me (in the Suhas chat) if you want me to fix it.`, "");
  }
  if (down.length) await say(`Sir, monitoring e ${down.length} ta somossa peyechi: ${down.map((c) => c.name + " (" + c.note + ")").join("; ")}. Ami 15 minute por abar check korbo.`);
  for (const c of back) { await ev("Suhas", `Monitor: ${c.name} is back online`, "ok"); await sb.from("aitech_needs").update({ status: "done" }).eq("title", "Monitor: " + c.name + " is down").eq("status", "open"); }
  if (back.length) await say(`Sir, ${back.map((c) => c.name).join(", ")} abar thik hoye geche.`);
  const rec = { t: Date.now(), checks: res, all_ok: res.every((c) => c.ok) };
  await sb.from("aitech_settings").upsert({ key: "monitor_last", value: rec });
  return rec;
}

// supervisor: retry failed tasks (max 2), then escalate to the Owner with a clear ask
async function supervise() {
  // Process customer inbox FIRST. Monitoring, reconciliation and daily-post work can
  // consume the cron time budget; never let those jobs starve WhatsApp replies.
  const { data: news } = await sb.from("aitech_inbox").select("*").eq("status", "new").gte("created_at", new Date(Date.now() - 10 * 60000).toISOString()).order("created_at", { ascending: false }).limit(1);
  for (const it of news ?? []) await processItem(it);

  const { data: failed } = await sb.from("aitech_tasks").select("id,text,emp,error,retries").eq("status", "failed").limit(20);
  let retried = 0, escalated = 0;
  for (const t of failed ?? []) {
    if ((t.retries ?? 0) < 2) { await sb.from("aitech_tasks").update({ status: "queued", error: null, retries: (t.retries ?? 0) + 1, progress: 0 }).eq("id", t.id); await ev("Suhas", `Auto-retry ${(t.retries ?? 0) + 1}/2: ${t.text}`, "info", t.id); retried++; continue; }
    const { count } = await sb.from("aitech_events").select("*", { count: "exact", head: true }).eq("task_id", t.id).eq("kind", "escalated");
    if ((count ?? 0) === 0) {
      await sb.from("aitech_events").insert({ who: "Suhas", text: "Escalated to Owner: " + t.text, kind: "escalated", task_id: t.id });
      await needOpen("help", null, "Task failed: " + t.text.slice(0, 60), `Employee ${t.emp ?? "?"} failed twice. Reason: ${clean(t.error ?? "unknown", 300)}. Please tell me how to proceed (or give the missing link/ID), and I will re-run it.`, "");
      await say(`Sir, ekta kaj ar hocche na: "${t.text.slice(0, 80)}". Karon: ${clean(t.error ?? "unknown", 120)}. Ami 2 bar chesta korechi. Apni ektu dekhe bole din, tahole baki kaj ami AI worker diye shesh korbo.`);
      escalated++;
    }
  }
  // Run non-customer background work only after the inbox has had its turn.
  try { await dailyPosts(); } catch { /* never block the supervisor */ }
  try { await monitorTick(); } catch { /* monitoring must never block the supervisor */ }
  try { await reconcileNeeds(); } catch { /* never block the supervisor */ }
  return { retried, escalated, inbox: (news ?? []).length };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers: cors });
  const url = new URL(req.url);
  // Meta webhook verification
  if (req.method === "GET" && url.searchParams.get("code") && url.searchParams.get("state")) {
    const txt = (m: string) => new Response(m, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    try {
      const st: any = await setting("li_state", null);
      if (!st || !st.v || Date.now() > Number(st.exp) || !safeEq(String(st.v), url.searchParams.get("state") || "")) return txt("Link expired or invalid. Please press Connect LinkedIn again in the app.");
      await sb.from("aitech_settings").upsert({ key: "li_state", value: null });
      const cs = await secret("linkedin_client_secret"); if (!cs) return txt("Client secret is not saved yet. Paste it in the app first.");
      const r = await fetch("https://www.linkedin.com/oauth/v2/accessToken", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code: url.searchParams.get("code")!, client_id: LI_ID, client_secret: cs, redirect_uri: `${SB_URL}/functions/v1/aitech-inbox` }), signal: AbortSignal.timeout(20000) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.access_token) return txt("LinkedIn refused: " + clean(d?.error_description ?? d?.error ?? "HTTP " + r.status, 160));
      await sb.from("aitech_secrets").upsert({ key: "linkedin_token", value: String(d.access_token), updated_at: new Date().toISOString() });
      await sb.from("aitech_settings").upsert({ key: "li_token_exp", value: new Date(Date.now() + Number(d.expires_in || 5184000) * 1000).toISOString() });
      await ev("Owner", "LinkedIn connected for personal posts", "ok"); await say("Sir, LinkedIn connect hoye geche. Ekhon apnar personal profile e daily post draft theke approve kore post korte parben.");
      return txt("LinkedIn connected. You can go back to the Suhas AI Tech app.");
    } catch (e) { return txt("Error: " + clean(String((e as Error).message), 120)); }
  }
  if (req.method === "GET") {
    const vt = await secret("fb_verify_token");
    if (url.searchParams.get("hub.mode") === "subscribe" && vt && safeEq(url.searchParams.get("hub.verify_token") || "", vt)) return new Response(url.searchParams.get("hub.challenge") || "", { status: 200 });
    return new Response("Forbidden", { status: 403 });
  }
  if (req.method !== "POST") return J({ error: "Method not allowed" }, 405);
  const raw = await req.text();
  const sig = req.headers.get("x-hub-signature-256");
  if (sig) { // Meta event
    const app = await secret("fb_app_secret");
    if (!app || !safeEq(sig.replace(/^sha256=/, ""), await hmac(app, raw))) return new Response("Forbidden", { status: 403 });
    let b: any; try { b = JSON.parse(raw); } catch { return J({ error: "bad" }, 400); }
    const items: any[] = [];
    const o5Jobs: string[] = [];
    for (const en of b?.entry ?? []) {
      for (const m of en?.messaging ?? []) {
        if (m?.message?.is_echo) continue;
        let text = clean(m?.message?.text ?? "", 1500); const sender = String(m.sender?.id ?? "");
        const atts = (m?.message?.attachments ?? []).filter((x: any) => ["file", "image", "audio", "video"].includes(x?.type) && x?.payload?.url).slice(0, 3); const marks: string[] = [];
        if (m?.reaction?.emoji) text = `[Reaction emoji: ${clean(m.reaction.emoji, 16)}]`;
        if (!text && !atts.length) continue;
        const nm = (sender && (await fbName(sender))) || "Messenger user"; const got: string[] = [];
        for (const x of atts) { if (x.type !== "file") { if (x.payload?.sticker_id && x.payload.url) marks.push(`[[MSGR:image|${encodeURIComponent(x.payload.url)}]]`); else if (x.payload?.sticker_id) text = (text ? text + "\n" : "") + "[Sticker image received; visual data unavailable]"; else marks.push(`[[MSGR:${x.type}|${encodeURIComponent(x.payload.url)}]]`); continue; } try { const f = await fetchBytes(x.payload.url); const fname = decodeURIComponent(new URL(x.payload.url).pathname.split("/").pop() || "file").slice(0, 60); await storeFile(f.bytes, fname, f.mime, "messenger", sender, nm); got.push(fname); } catch { /* keep going */ } }
        if (got.length) text = (text ? text + "\n" : "") + `[Candidate sent ${got.length} file(s) / CV: ${got.join(", ")}]`; if (marks.length) text = (text ? text + "\n" : "") + marks.join("\n"); if (!text) text = "[Sent an attachment]";
        const row = { channel: "messenger", thread: sender, mid: String(m.message?.mid ?? crypto.randomUUID()), name: nm, msg: text };
        const { data } = await sb.from("aitech_inbox").insert(row).select().maybeSingle(); if (data) items.push(data);
      }
      for (const ch of en?.changes ?? []) {
        const v = ch?.value;
        if (ch?.field === "feed" && v?.item === "comment" && v?.verb === "add") {
          const commentId = String(v.comment_id ?? ""), authorId = String(v.from?.id ?? ""), pageId = String(en.id ?? ""), message = clean(v.message ?? "", 1500);
          if (commentId && message && authorId !== pageId) {
            const { data: seen } = await sb.from("aitech_inbox").select("id").eq("mid", commentId).maybeSingle();
            if (!seen) { const { data: row } = await sb.from("aitech_inbox").insert({ channel: "facebook_comment", thread: commentId, mid: commentId, name: clean(v.from?.name ?? "Facebook user", 60), msg: message }).select().maybeSingle(); if (row) items.push(row); }
          }
        }
        if (!v?.messages) continue; const wtok = await secret("whatsapp_token");
        for (const m of v.messages) {
          const from = String(m?.from ?? ""); if (!from) continue; const nm = clean(v?.contacts?.[0]?.profile?.name ?? "", 60) || "WhatsApp " + from.slice(-4);
          let text = m.type === "text" ? clean(m?.text?.body ?? "", 1500) : clean(m?.[m.type]?.caption ?? "", 600);
          let o5JobId: string | null = null, o5PdfReceived = false;
          if (m.type === "text" && text) {
            const { data: pending } = await sb.from("o5_bill_jobs").select("id,clarification_text").eq("sender", from).eq("status", "awaiting_identity").order("created_at", { ascending: true }).limit(1).maybeSingle();
            if (pending) {
              const combined = [pending.clarification_text, text].filter(Boolean).join("\n").slice(0, 1200);
              await sb.from("o5_bill_jobs").update({ clarification_text: combined, status: "queued", updated_at: new Date().toISOString() }).eq("id", pending.id);
              await sb.from("aitech_inbox").insert({ channel: "whatsapp", thread: from, mid: String(m.id ?? crypto.randomUUID()), name: nm, msg: text, status: "skipped", handled_at: new Date().toISOString() });
              o5Jobs.push(String(pending.id));
              continue;
            }
          }
          if (["audio", "video", "image", "sticker"].includes(m.type) && m?.[m.type]?.id) text = (text ? text + "\n" : "") + `[[WA:${m.type}|${m[m.type].id}]]`;
          if (m.type === "reaction" && m?.reaction?.emoji) text = `[Reaction emoji: ${clean(m.reaction.emoji, 16)}]`;
          if (["document"].includes(m.type) && wtok && m?.[m.type]?.id) {
            try {
              const mediaUrl = await graphUrl(`https://graph.facebook.com/v23.0/${encodeURIComponent(m[m.type].id)}`, wtok); const mr = await fetch(mediaUrl, { headers: { Authorization: "Bearer " + wtok }, signal: AbortSignal.timeout(10000) }); const md = await mr.json().catch(() => ({}));
              if (md?.url) {
                const f = await fetchBytes(md.url, { Authorization: "Bearer " + wtok });
                const fname = clean(m?.document?.filename ?? "", 60) || (m.type + "-" + Date.now());
                const mime = md.mime_type || f.mime || "application/octet-stream";
                const savedPath = await storeFile(f.bytes, fname, mime, "whatsapp", from, nm);
                if (/pdf/i.test(mime) || /\.pdf$/i.test(fname)) {
                  o5PdfReceived = true;
                  const inboundId = String(m.id ?? crypto.randomUUID());
                  let { data: job } = await sb.from("o5_bill_jobs").insert({ sender: from, sender_name: nm, inbound_message_id: inboundId, source_file_path: savedPath, source_file_name: fname, mime, status: "queued" }).select().maybeSingle();
                  if (!job) { const { data: existing } = await sb.from("o5_bill_jobs").select("id").eq("inbound_message_id", inboundId).maybeSingle(); job = existing; }
                  if (job?.id) { o5JobId = String(job.id); text = "[O5 Bill PDF received: " + fname + "]"; }
                } else {
                  text = (text ? text + "\n" : "") + `[Candidate sent a file / CV: ${fname}]`;
                }
              }
            } catch (e) { await ev("Suhasini", "WhatsApp document storage failed: " + clean((e as Error).message, 120), "warn"); }
          }
          if (!text) text = "[Sent an attachment]";
          const { data } = await sb.from("aitech_inbox").insert({ channel: "whatsapp", thread: from, mid: String(m.id ?? crypto.randomUUID()), name: nm, msg: text, status: o5PdfReceived ? "skipped" : "new", handled_at: o5PdfReceived ? new Date().toISOString() : null }).select().maybeSingle();
          if (data && !o5PdfReceived) items.push(data);
          if (o5JobId) {
            o5Jobs.push(o5JobId);
            try { await waSend(from, "আপনার PDF পেয়েছি। O5 AI এখন Employee Name, Employee ID এবং expense details যাচাই করে Excel তৈরি করছে।"); } catch { /* worker will still process the job */ }
          }
        }
      }
    }
    const o5Run = Promise.all([...new Set(o5Jobs)].map(async (jobId) => {
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
      if (!serviceKey) throw new Error("O5 worker service key is not configured.");
      const response = await fetch(`${SB_URL}/functions/v1/o5-whatsapp-worker`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + serviceKey, "apikey": serviceKey },
        body: JSON.stringify({ action: "process", jobId }),
        signal: AbortSignal.timeout(120000),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        await sb.from("o5_bill_jobs").update({ status: "failed", error: "O5 worker HTTP " + response.status + ": " + clean(detail, 180), updated_at: new Date().toISOString() }).eq("id", jobId);
      }
    }));
    const run = Promise.all([Promise.all(items.map(processItem)), o5Run]);
    try { (globalThis as any).EdgeRuntime.waitUntil(run); } catch { await run; }
    return J({ ok: true });
  }
  let b: any; try { b = JSON.parse(raw); } catch { return J({ error: "Invalid JSON" }, 400); }
  const action = clean(b?.action, 40);
  if (action === "health") return J({ ok: true });
  if (action === "tick") { const r = await supervise(); return J({ ok: true, ...r }); }
  if (!(await ownerOk(req))) return J({ error: "Unauthorized" }, 401);
  try {
    switch (action) {
      case "state": {
        if (!(await setting("social_needs_v1", null))) { await ensureSetup(); await sb.from("aitech_settings").upsert({ key: "social_needs_v1", value: true }); }
        const [posts, cvs, cvc, wa, li, vac, xr, dp, exp] = await Promise.all([
          sb.from("aitech_posts").select("id,channel,text,topic,status,error,image_url,created_at").neq("text", "(generating)").order("created_at", { ascending: false }).limit(12),
          sb.from("aitech_cvs").select("name,file_name,channel,created_at").order("created_at", { ascending: false }).limit(5),
          sb.from("aitech_cvs").select("*", { count: "exact", head: true }), secret("whatsapp_token"), secret("linkedin_token"),
          setting("open_vacancies", ""), setting("extra_rules", ""), setting("daily_posts", "on"), setting("li_token_exp", null)]);
        const [inbox, needs, tok, app] = await Promise.all([
          sb.from("aitech_inbox").select("id,channel,name,msg,draft,status,reason,error,created_at").order("created_at", { ascending: false }).limit(30),
          sb.from("aitech_needs").select("*").eq("status", "open").order("created_at"),
          secret("fb_page_token"), secret("fb_app_secret")]);
        return J({ ok: true, inbox: inbox.data ?? [], needs: needs.data ?? [], autopilot: String(await setting("autopilot_messenger", "draft")), whatsapp_autopilot: String(await setting("autopilot_whatsapp", "draft")), secrets: { fb_page_token: !!tok, fb_app_secret: !!app, whatsapp_token: !!wa, linkedin_token: !!li }, posts: await Promise.all((posts.data ?? []).map(async (p: any) => {
           if (!p.image_url || /^https:\/\//i.test(String(p.image_url))) return { ...p, image_preview: p.image_url || null };
           const { data: signed } = await sb.storage.from("aitech-files").createSignedUrl(String(p.image_url), 3600);
           return { ...p, image_preview: signed?.signedUrl ?? null };
         })), cvs: cvs.data ?? [], cv_count: cvc.count ?? 0, rules: { vacancies: String(vac || ""), extra: String(xr || "") }, daily_posts: String(dp), li_exp: exp, webhook: `${SB_URL}/functions/v1/aitech-inbox`, monitor: await setting("monitor_last", null), conn: (await setting("conn_status", null))?.c ?? null });
      }
      case "monitor_run": return J({ ok: true, monitor: await monitorTick(true) });
      case "setup": await ensureSetup(); return J({ ok: true });
      case "autopilot_set": {
        const m = clean(b.mode, 10); if (!["off", "draft", "auto"].includes(m)) return J({ error: "Bad mode" }, 400);
        await sb.from("aitech_settings").upsert({ key: "autopilot_messenger", value: m }); await ev("Owner", "Messenger autopilot: " + m, "info"); return J({ ok: true });
      }
      case "whatsapp_autopilot_set": {
        const m = clean(b.mode, 10); if (!["off", "draft", "auto"].includes(m)) return J({ error: "Bad mode" }, 400);
        await sb.from("aitech_settings").upsert({ key: "autopilot_whatsapp", value: m }); await ev("Owner", "WhatsApp autopilot: " + m, "info"); return J({ ok: true, whatsapp_autopilot: m });
      }
      case "need_save": {
        const id = clean(b.id, 60), val = clean(b.value, 1000);
        const { data: n } = await sb.from("aitech_needs").select("*").eq("id", id).maybeSingle();
        if (!n) return J({ error: "Not found" }, 404);
        if (n.field) {
          if (val.length < 8) return J({ error: "Value too short" }, 400);
          const RX: Record<string, [RegExp, string]> = { fb_page_token: [/^EAA[A-Za-z0-9_-]{60,}$/, "A Facebook Page access token starts with EAA and is long (150+ characters). This looks like a different value."], whatsapp_token: [/^EAA[A-Za-z0-9_-]{60,}$/, "A WhatsApp access token starts with EAA and is one long line. This looks like a different value."], fb_app_secret: [/^[0-9a-f]{32}$/, "A Facebook App Secret is exactly 32 letters/numbers (a-f, 0-9). This looks like a different value (maybe the LinkedIn secret?)."], whatsapp_phone_id: [/^\d{10,20}$/, "Phone number ID is digits only (about 15 digits)."], linkedin_client_secret: [/^WPL_[A-Za-z0-9._=-]{10,}$/, "A LinkedIn Client Secret starts with WPL_."] };
          const rx = RX[n.field]; if (rx && !rx[0].test(val)) return J({ error: rx[1] }, 400); await sb.from("aitech_secrets").upsert({ key: n.field, value: val, updated_at: new Date().toISOString() }); }
        if (n.field) {
          const st: any = await reconcileNeeds(true), key = NEED_KEY[n.field], cc = key ? st.c[key] : null;
          await ev("Owner", "Provided: " + n.title + (cc ? (cc.ok ? " (verified)" : " (NOT working: " + cc.why + ")") : ""), cc && !cc.ok ? "escalated" : "ok");
          if (cc && !cc.ok && !/not added yet/.test(cc.why)) return J({ error: "Saved, but it is WRONG: " + cc.why }, 400);
          return J({ ok: true });
        }
        await sb.from("aitech_needs").update({ status: "done" }).eq("id", id); await ev("Owner", "Provided: " + n.title, "ok"); return J({ ok: true });
      }
      case "need_dismiss": await sb.from("aitech_needs").update({ status: "dismissed" }).eq("id", clean(b.id, 60)); return J({ ok: true });
      case "send_draft": {
        const { data: it } = await sb.from("aitech_inbox").select("*").eq("id", clean(b.id, 60)).maybeSingle();
        if (!it || !["messenger", "whatsapp", "facebook_comment"].includes(it.channel)) return J({ error: "Only Messenger, WhatsApp or Facebook comment drafts can be sent from here" }, 400);
        const text = clean(b.text, 1900) || it.draft; if (!text) return J({ error: "No text" }, 400);
        try { await sendOut(it, text); } catch (e) { await sb.from("aitech_inbox").update({ status: "failed", error: String((e as Error).message).slice(0, 200) }).eq("id", it.id); return J({ error: String((e as Error).message) }, 502); }
        await sb.from("aitech_inbox").update({ status: "sent", draft: text, handled_at: new Date().toISOString() }).eq("id", it.id); await ev("Owner", "Approved & sent " + it.channel + " reply", "ok"); return J({ ok: true });
      }
      case "skip": await sb.from("aitech_inbox").update({ status: "skipped", handled_at: new Date().toISOString() }).eq("id", clean(b.id, 60)); return J({ ok: true });
      case "li_paste": {
        const msg = clean(b.msg, 1500); if (!msg) return J({ error: "Empty" }, 400);
        const { data: row } = await sb.from("aitech_inbox").insert({ channel: "linkedin", name: clean(b.name, 60) || "LinkedIn contact", msg, mid: crypto.randomUUID() }).select().single();
        await processItem(row); const { data } = await sb.from("aitech_inbox").select("draft,status").eq("id", row.id).single(); return J({ ok: true, draft: data?.draft ?? "" });
      }
      case "posts_generate": { const n = await generatePosts(clean(b.topic, 120), "manual"); return J({ ok: true, created: n }); }
      case "post_image_upload": {
        const id = clean(b.id, 60), image = clean(b.image, 4500000);
        if (!id || !image || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) return J({ error: "Post and valid image data are required" }, 400);
        const { data: p } = await sb.from("aitech_posts").select("id,channel,status").eq("id", id).maybeSingle();
        if (!p || p.channel !== "facebook_page" || !["draft", "failed"].includes(p.status)) return J({ error: "Image can only be attached to an unpublished Facebook Page draft" }, 409);
        const bytes = Uint8Array.from(atob(image), c => c.charCodeAt(0));
        if (bytes.length > 3200000) return J({ error: "Watermarked image must be under 3.2 MB" }, 413);
        const path = `social/${Date.now()}-${crypto.randomUUID()}.jpg`;
        const up = await sb.storage.from("aitech-files").upload(path, bytes, { contentType: "image/jpeg", upsert: false });
        if (up.error) return J({ error: "Could not save image: " + clean(up.error.message, 120) }, 502);
        await sb.from("aitech_posts").update({ image_url: path }).eq("id", id);
        await ev("Owner", "Watermarked image attached to Facebook draft", "ok"); return J({ ok: true });
      }
      case "post_publish": {
        const { data: p } = await sb.from("aitech_posts").select("*").eq("id", clean(b.id, 60)).maybeSingle(); if (!p) return J({ error: "Not found" }, 404);
        if (!["draft", "failed"].includes(p.status)) return J({ error: "Only an unpublished draft can be approved" }, 409);
        const text = clean(b.text, 2800) || p.text;
        try { const id = await publishPost(p, text); await sb.from("aitech_posts").update({ status: "published", text, result: id, error: null, published_at: new Date().toISOString() }).eq("id", p.id); await ev("Owner", "Approved & published on " + p.channel, "ok"); return J({ ok: true }); }
        catch (e) { await sb.from("aitech_posts").update({ status: "failed", text, error: String((e as Error).message).slice(0, 200) }).eq("id", p.id); return J({ error: String((e as Error).message) }, 502); }
      }
      case "post_done": await sb.from("aitech_posts").update({ status: "published", published_at: new Date().toISOString(), result: "manual" }).eq("id", clean(b.id, 60)); return J({ ok: true });
      case "post_skip": await sb.from("aitech_posts").update({ status: "skipped" }).eq("id", clean(b.id, 60)); return J({ ok: true });
      case "rules_set": {
        await sb.from("aitech_settings").upsert([{ key: "open_vacancies", value: clean(b.vacancies, 1200) }, { key: "extra_rules", value: clean(b.extra, 3000) }]);
        if (["on", "off"].includes(clean(b.daily, 5))) await sb.from("aitech_settings").upsert({ key: "daily_posts", value: clean(b.daily, 5) }); return J({ ok: true });
      }
      case "li_connect": {
        if (!(await secret("linkedin_client_secret"))) return J({ error: "Paste the LinkedIn Client Secret first (Needs card)" }, 400);
        const v = hex(crypto.getRandomValues(new Uint8Array(16)).buffer); await sb.from("aitech_settings").upsert({ key: "li_state", value: { v, exp: Date.now() + 10 * 60000 } });
        return J({ ok: true, url: `https://www.linkedin.com/oauth/v2/authorization?response_type=code&client_id=${LI_ID}&redirect_uri=${encodeURIComponent(SB_URL + "/functions/v1/aitech-inbox")}&state=${v}&scope=${encodeURIComponent("openid profile w_member_social")}` });
      }
      case "supervise": return J({ ok: true, ...(await supervise()) });
      default: return J({ error: "Unknown action" }, 400);
    }
  } catch (e) { return J({ error: String((e as Error).message).slice(0, 200) }, 500); }
});
