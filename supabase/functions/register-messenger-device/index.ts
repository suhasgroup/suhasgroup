import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://suhasgroup.pages.dev",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    if (origin && origin !== "https://suhasgroup.pages.dev") return json({ error: "Origin not allowed." }, 403);
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (origin && origin !== "https://suhasgroup.pages.dev") return json({ error: "Origin not allowed." }, 403);

  try {
    const authHeader = req.headers.get("authorization") || "";
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) return json({ error: "Authentication required." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!supabaseUrl || !serviceRoleKey) return json({ error: "Server configuration is incomplete." }, 500);

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: authData, error: authError } = await admin.auth.getUser(match[1]);
    if (authError || !authData.user) return json({ error: "Invalid session." }, 401);

    const body = await req.json();
    const token = typeof body.token === "string" ? body.token.trim() : "";
    const appId = typeof body.app_id === "string" ? body.app_id : "";
    if (token.length < 20 || token.length > 4096) return json({ error: "Invalid FCM token." }, 400);
    if (body.platform !== "android" || appId !== "com.suhasMessenger.app") {
      return json({ error: "Unsupported app or platform." }, 400);
    }

    const { error } = await admin.from("suhas_android_push_tokens").upsert({
      user_id: authData.user.id,
      fcm_token: token,
      platform: "android",
      app_id: "com.suhasMessenger.app",
      updated_at: new Date().toISOString(),
    }, { onConflict: "fcm_token" });
    if (error) throw error;

    return json({ ok: true, registered: true });
  } catch (error) {
    console.error("Messenger device registration failed:", error instanceof Error ? error.message : "unknown");
    return json({ error: "Device registration failed." }, 500);
  }
});
