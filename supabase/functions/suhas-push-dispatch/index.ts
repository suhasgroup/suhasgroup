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
    Deno.env.get("VAPID_SUBJECT") || "https://suhasgroup.pages.dev",
    publicKey,
    privateKey,
  );
  return publicKey;
}


function b64url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function utf8b64url(value: string) {
  return b64url(new TextEncoder().encode(value));
}
function pemBytes(pem: string) {
  const clean = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const raw = atob(clean);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
async function firebaseAccessToken(sa: any) {
  const now = Math.floor(Date.now() / 1000);
  const head = utf8b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = utf8b64url(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = head + "." + claims;
  const key = await crypto.subtle.importKey(
    "pkcs8", pemBytes(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned),
  ));
  const assertion = unsigned + "." + b64url(signature);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error("Firebase OAuth token exchange failed.");
  return result.access_token as string;
}
async function sendFcmToUser(db: any, userId: string, payload: Record<string, string>) {
  const raw = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON") || "";
  if (!raw) return { configured: false, sent: 0 };
  const sa = JSON.parse(raw);
  if (!sa.project_id || !sa.client_email || !sa.private_key) {
    throw new Error("Firebase service-account secret is incomplete.");
  }
  let deviceQuery = db.from("suhas_android_push_tokens")
    .select("id,fcm_token").eq("user_id", userId);
  if (payload.type === "incoming_call") {
    deviceQuery = deviceQuery.eq("app_id", "com.suhasMessenger.app");
  }
  const { data: devices, error } = await deviceQuery;
  if (error) throw error;
  if (!devices?.length) return { configured: true, sent: 0 };
  const accessToken = await firebaseAccessToken(sa);
  const results = await Promise.all(devices.map(async (device: any) => {
    try {
      const response = await fetch(
        "https://fcm.googleapis.com/v1/projects/" + sa.project_id + "/messages:send",
        {
          method: "POST",
          headers: { "Authorization": "Bearer " + accessToken, "Content-Type": "application/json" },
          body: JSON.stringify({
            message: {
              token: device.fcm_token,
              data: payload,
              android: {
                priority: "HIGH",
                // Retain call events while a device is offline; the native app
                // re-checks the durable invite and shows a missed-call alert
                // instead of ringing after the 45-second invite expires.
                ttl: payload.type === "incoming_call" ? "2419200s" : "60s",
              },
            },
          }),
        },
      );
      if (response.ok) return true;
      const errorBody = await response.text();
      if (response.status === 404 || errorBody.includes("UNREGISTERED")) {
        await db.from("suhas_android_push_tokens").delete().eq("id", device.id);
      }
      return false;
    } catch (_) { return false; }
  }));
  return { configured: true, sent: results.filter(Boolean).length };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    if (req.method === "GET") {
      const url = new URL(req.url);
      if (url.searchParams.get("action") !== "public-key") return json({ error: "Not found" }, 404);
      const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") || "";
      if (!publicKey) return json({ error: "VAPID public key is not configured." }, 503);
      return json({ publicKey, privateKeyConfigured: !!Deno.env.get("VAPID_PRIVATE_KEY") });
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
      const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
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
      const nativeCall = await sendFcmToUser(db, invite.recipient_id, {
        type: "incoming_call",
        call_id: invite.call_id,
        caller_id: invite.caller_id,
        caller_name: callerName,
        call_type: invite.is_video ? "video" : "audio",
        expires_at: invite.expires_at,
        conversation_id: invite.conversation_id || "",
        call_url: "https://suhasgroup.pages.dev/messenger.html?incomingCall=" + encodeURIComponent(invite.call_id),
      });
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
        native_fcm: nativeCall,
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

    let nativeFcm = { configured: false, sent: 0 };
    if (notification.kind === "message" && notification.entity_id) {
      const { data: messageRow } = await db.from("suhas_messages")
        .select("conversation_id,body,sender_id")
        .eq("id", notification.entity_id).maybeSingle();
      if (messageRow?.conversation_id) {
        const [{ data: sender }, { data: conversation }] = await Promise.all([
          db.from("suhas_public_profiles").select("full_name").eq("user_id", notification.actor_id).maybeSingle(),
          db.from("suhas_conversations").select("id").eq("id", messageRow.conversation_id).maybeSingle(),
        ]);
        nativeFcm = await sendFcmToUser(db, notification.recipient_id, {
          type: "message",
          conversation_id: messageRow.conversation_id,
          sender_name: sender?.full_name || "SUHAS member",
          body: String(messageRow.body || notification.message || "New message").slice(0, 500),
          chat_url: "https://suhasgroup.pages.dev/messenger.html#/c/" + messageRow.conversation_id,
        });
      }
    }
    const { data: subscriptions, error: subscriptionError } = await db
      .from("suhas_push_subscriptions")
      .select("id,endpoint,p256dh,auth")
      .eq("user_id", notification.recipient_id);
    if (subscriptionError) throw subscriptionError;
    // Web Push needs VAPID keys only when at least one browser subscription exists.
    if ((subscriptions || []).length > 0) pushKeys();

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
      native_fcm: nativeFcm,
    });
  } catch (error: any) {
    return json({ error: String(error?.message || error || "Unknown push error") }, 500);
  }
});
