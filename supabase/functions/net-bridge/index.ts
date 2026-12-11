import { createClient } from "npm:@supabase/supabase-js@2";

// Suhas Net accounts are the main accounts. This bridge lets Suhas Messenger
// (which stores chats in this project) sign in with the same email/password.
const NET_URL = "https://pokxiylebwzoxunccuwm.supabase.co";
const NET_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBva3hpeWxlYnd6b3h1bmNjdXdtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ2MDI2MDAsImV4cCI6MjExMDE3ODYwMH0.vmV5UzCIuF41tqrvyFN-OGeAnwxMlqdNTrFGrh7Gkuc";
const URL_ = Deno.env.get("SUPABASE_URL")!;
const SRV = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const admin = createClient(URL_, SRV, { auth: { persistSession: false } });

async function findUser(email: string) {
  for (let p = 1; p < 10; p++) {
    const { data } = await admin.auth.admin.listUsers({ page: p, perPage: 200 });
    const u = data?.users?.find((x) => (x.email || "").toLowerCase() === email.toLowerCase());
    if (u) return u;
    if (!data?.users?.length || data.users.length < 200) break;
  }
  return null;
}
async function ensureProfile(id: string, email: string, name: string, photo: string | null) {
  const { data } = await admin.from("suhas_member_profiles").select("user_id").eq("user_id", id).maybeSingle();
  if (!data) await admin.from("suhas_member_profiles").insert({ user_id: id, email, full_name: name || email.split("@")[0], profile_photo_url: photo, profile_complete: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const b = await req.json();
    if (b.action === "login") {
      const email = String(b.email || "").trim().toLowerCase(), password = String(b.password || "");
      if (!email || !password) return json({ error: "missing" }, 400);
      const r = await fetch(NET_URL + "/auth/v1/token?grant_type=password", { method: "POST", headers: { apikey: NET_ANON, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      if (!r.ok) return json({ error: "invalid_credentials" }, 401);
      const net = await r.json();
      let name = net.user?.user_metadata?.full_name || "", photo: string | null = null;
      try {
        const pr = await fetch(`${NET_URL}/rest/v1/net_profiles?id=eq.${net.user.id}&select=full_name,avatar_url`, { headers: { apikey: NET_ANON, Authorization: "Bearer " + net.access_token } });
        const rows = await pr.json();
        if (rows?.[0]) { name = rows[0].full_name || name; photo = rows[0].avatar_url || null; }
      } catch (_) {}
      let u = await findUser(email);
      if (!u) {
        const c = await admin.auth.admin.createUser({ email, password, email_confirm: true });
        if (c.error) return json({ error: "create_failed" }, 500);
        u = c.data.user;
      } else if (u.app_metadata?.suhas_net_link_pending === true) {
        // Only a placeholder created by peer resolution may receive its first Net password.
        const linked = await admin.auth.admin.updateUserById(u.id, {
          password,
          email_confirm: true,
          app_metadata: { ...(u.app_metadata || {}), suhas_net_link_pending: false },
        });
        if (linked.error) return json({ error: "link_failed" }, 500);
        u = linked.data.user;
      } else {
        // Never overwrite an established Messenger password during a Net login.
        const verify = createClient(URL_, ANON, { auth: { persistSession: false } });
        const checked = await verify.auth.signInWithPassword({ email, password });
        if (checked.error || !checked.data.user || checked.data.user.id !== u.id) {
          return json({ error: "messenger_password_mismatch" }, 409);
        }
      }
      await ensureProfile(u!.id, email, name, photo);
      const s = createClient(URL_, ANON, { auth: { persistSession: false } });
      const { data, error } = await s.auth.signInWithPassword({ email, password });
      if (error || !data.session) return json({ error: "signin_failed" }, 500);
      return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
    }
    if (b.action === "resolve") {
      const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
      const me = await admin.auth.getUser(jwt);
      if (me.error || !me.data.user) return json({ error: "unauthorized" }, 401);
      const email = String(b.email || "").trim().toLowerCase();
      if (!email) return json({ error: "missing" }, 400);
      let u = await findUser(email);
      if (!u) {
        const c = await admin.auth.admin.createUser({
          email,
          password: crypto.randomUUID() + crypto.randomUUID(),
          email_confirm: true,
          app_metadata: { suhas_net_link_pending: true },
        });
        if (c.error) return json({ error: "not_found" }, 404);
        u = c.data.user;
      }
      await ensureProfile(u!.id, email, String(b.name || ""), null);
      return json({ id: u!.id });
    }
    return json({ error: "bad_action" }, 400);
  } catch (e) {
    return json({ error: "server", detail: String(e) }, 500);
  }
});
