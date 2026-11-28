import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-push-secret",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function pushKeys() {
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") || "";
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY") || "";
  if (!publicKey || !privateKey) throw new Error("VAPID keys are missing from Supabase Edge Function secrets.");
  webpush.setVapidDetails(
    Deno.env.get("VAPID_SUBJECT") || "https://suhasgroup.vercel.app",
    publicKey,
    privateKey,
  );
  return publicKey;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    if (req.method === "GET") {
      const url = new URL(req.url);
      if (url.searchParams.get("action") !== "public-key") return json({ error: "Not found" }, 404);
      const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") || "";
      if (!publicKey) return json({ error: "VAPID public key is not configured." }, 503);
      return json({ publicKey });
    }

    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

    const body = await req.json();
    const dbUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!dbUrl || !serviceKey) return json({ error: "Push dispatch database configuration is missing." }, 500);
    const { createClient } = await import("npm:@supabase/supabase-js@2");
    const db = createClient(dbUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Call invitations are authenticated with the caller's Supabase session.
    if (body.action === "call-invite") {
      const token = (req.headers.get("authorization") || "").replace(/^Bearer\\s+/i, "");
      if (!token) return json({ error: "Authentication required." }, 401);
      const { data: authData, error: authError } = await db.auth.getUser(token);
      if (authError || !authData?.user) return json({ error: "Invalid session." }, 401);

      const callId = String(body.call_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(callId)) return json({ error: "Valid call_id required." }, 400);
      const { data: invite, error: inviteError } = await db
        .from("suhas_call_invites")
        .select("call_id,caller_id,recipient_id,conversation_id,is_video,status,expires_at")
        .eq("call_id", callId)
        .eq("caller_id", authData.user.id)
        .maybeSingle();
      if (inviteError || !invite) return json({ error: "Call invitation not found." }, 404);
      if (invite.status !== "ringing" || new Date(invite.expires_at).getTime() <= Date.now()) {
        return json({ error: "Call invitation has expired." }, 410);
      }

      const publicKey = pushKeys();
      const [{ data: subscriptions, error: subscriptionError }, { data: profile }] = await Promise.all([
        db.from("suhas_push_subscriptions")
          .select("id,endpoint,p256dh,auth")
          .eq("user_id", invite.recipient_id),
        db.from("suhas_public_profiles")
          .select("full_name,profile_photo_url")
          .eq("user_id", authData.user.id)
          .maybeSingle(),
      ]);
      if (subscriptionError) throw subscriptionError;

      const callerName = profile?.full_name || "SUHAS member";
      const callType = invite.is_video ? "video" : "audio";
      const payload = JSON.stringify({
        title: invite.is_video ? "Incoming video call" : "Incoming audio call",
        body: callerName + " is calling you. Tap to answer.",
        kind: "call-invite",
        callId: invite.call_id,
        callerId: invite.caller_id,
        callerName,
        callerPhoto: profile?.profile_photo_url || null,
        video: !!invite.is_video,
        conversationId: invite.conversation_id,
        url: "/messenger.html?incomingCall=" + encodeURIComponent(invite.call_id),
      });

      const results = await Promise.all((subscriptions || []).map(async (sub: any) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload,
            { TTL: 60, urgency: "high" },
          );
          return { sent: true };
        } catch (error: any) {
          if (error?.statusCode === 404 || error?.statusCode === 410) {
            await db.from("suhas_push_subscriptions").delete().eq("id", sub.id);
          }
          return { sent: false, status: error?.statusCode || 0 };
        }
      }));
      return json({
        ok: true,
        call_id: invite.call_id,
        subscriptions: results.length,
        sent: results.filter((result) => result.sent).length,
      });
    }

    // Preserve the existing notification dispatcher contract and Vault secret check.
    const expected = Deno.env.get("PUSH_DISPATCH_SECRET") || "";
    if (!expected || req.headers.get("x-push-secret") !== expected) {
      return json({ error: "Unauthorized" }, 401);
    }
    const notificationId = body.notification_id;
    if (!notificationId) return json({ error: "notification_id required" }, 400);
    const { data: notification, error: notificationError } = await db
      .from("suhas_notifications")
      .select("id,recipient_id,actor_id,kind,entity_type,entity_id,message")
      .eq("id", notificationId)
      .maybeSingle();
    if (notificationError || !notification) return json({ error: "Notification not found" }, 404);

    pushKeys();
    const { data: subscriptions, error: subscriptionError } = await db
      .from("suhas_push_subscriptions")
      .select("id,endpoint,p256dh,auth")
      .eq("user_id", notification.recipient_id);
    if (subscriptionError) throw subscriptionError;

    const payload = JSON.stringify({
      title: "SUHAS-MAX",
      body: notification.message || "You have a new notification",
      kind: notification.kind,
      notificationId: notification.id,
      url: "/social.html?tab=notifications",
    });
    const results = await Promise.all((subscriptions || []).map(async (sub: any) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
        );
        return { id: sub.id, sent: true };
      } catch (error: any) {
        if (error?.statusCode === 404 || error?.statusCode === 410) {
          await db.from("suhas_push_subscriptions").delete().eq("id", sub.id);
        }
        return { id: sub.id, sent: false, status: error?.statusCode || 0 };
      }
    }));
    return json({
      ok: true,
      notification_id: notification.id,
      subscriptions: results.length,
      results,
    });
  } catch (error: any) {
    return json({ error: String(error?.message || error || "Unknown push error") }, 500);
  }
});
