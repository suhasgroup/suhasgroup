// Issues short-lived Cloudflare Realtime TURN credentials to signed-in Suhasgroup users.
// CF_TURN_API_TOKEN must contain the TURN key secret (the "key" returned when the TURN key was created),
// not the account-wide Cloudflare API token.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const keyId = Deno.env.get("CF_TURN_KEY_ID");
  const keySecret = Deno.env.get("CF_TURN_API_TOKEN");
  if (!keyId || !keySecret) {
    return json({ error: "TURN credentials are not configured in Supabase Edge Function secrets." }, 503);
  }

  try {
    const upstream = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${keySecret}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl: 21600 }),
      },
    );

    if (!upstream.ok) {
      console.error("Cloudflare TURN credential generation failed; HTTP", upstream.status);
      return json({ error: "Cloudflare could not issue call relay credentials. Check the TURN key ID and TURN key secret in Supabase." }, 502);
    }

    const data = await upstream.json();
    if (!Array.isArray(data?.iceServers)) {
      console.error("Cloudflare TURN response did not include an iceServers array.");
      return json({ error: "Cloudflare returned an invalid call relay response." }, 502);
    }

    const iceServers = data.iceServers
      .filter((server: any) => server && Array.isArray(server.urls) && server.urls.length)
      .map((server: any) => ({
        urls: server.urls.filter((url: unknown) =>
          typeof url === "string" && !/:53(?:\?|$)/.test(url)
        ),
        ...(typeof server.username === "string" ? { username: server.username } : {}),
        ...(typeof server.credential === "string" ? { credential: server.credential } : {}),
      }))
      .filter((server: any) => server.urls.length);

    if (!iceServers.some((server: any) => server.urls.some((url: string) => url.startsWith("turn:") || url.startsWith("turns:")))) {
      return json({ error: "Cloudflare did not return a usable TURN relay server." }, 502);
    }

    return json({ iceServers });
  } catch (error) {
    console.error("TURN credential function error:", error);
    return json({ error: "Unable to prepare call relay credentials right now." }, 502);
  }
});
