import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(payload: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlEncodeJson(obj: unknown): string {
  const json = JSON.stringify(obj);
  return base64UrlEncodeBytes(new TextEncoder().encode(json));
}

async function createLiveKitJwt(params: {
  apiKey: string;
  apiSecret: string;
  roomName: string;
  participantIdentity: string;
  participantName: string;
  ttlSeconds?: number;
}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const ttl = params.ttlSeconds ?? 6 * 3600;

  const headerSegment = base64UrlEncodeJson({
    alg: "HS256",
    typ: "JWT",
  });

  const payloadSegment = base64UrlEncodeJson({
    iss: params.apiKey,
    sub: params.participantIdentity,
    nbf: now - 10,
    exp: now + ttl,
    jti: crypto.randomUUID(),
    name: params.participantName,
    video: {
      room: params.roomName,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    },
  });

  const signingInput = `${headerSegment}.${payloadSegment}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(params.apiSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(signingInput)
  );
  const sigSegment = base64UrlEncodeBytes(new Uint8Array(sigBuffer));

  return `${signingInput}.${sigSegment}`;
}

function cleanEnvSecret(name: string): string {
  return (Deno.env.get(name) ?? "")
    .trim()
    .replace(/^['"]+|['"]+$/g, "")
    .trim();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed. Use POST." }, 200);
  }

  try {
    let livekitUrl = cleanEnvSecret("LIVEKIT_URL");
    const apiKey = cleanEnvSecret("LIVEKIT_API_KEY");
    const apiSecret = cleanEnvSecret("LIVEKIT_API_SECRET");

    const missing: string[] = [];
    if (!livekitUrl) missing.push("LIVEKIT_URL");
    if (!apiKey) missing.push("LIVEKIT_API_KEY");
    if (!apiSecret) missing.push("LIVEKIT_API_SECRET");

    if (missing.length > 0) {
      return jsonResponse(
        {
          error: `Missing LiveKit secrets in Supabase Edge Functions: ${missing.join(", ")}`,
        },
        200
      );
    }

    if (livekitUrl.startsWith("https://")) {
      livekitUrl = `wss://${livekitUrl.slice("https://".length)}`;
    } else if (livekitUrl.startsWith("http://")) {
      livekitUrl = `ws://${livekitUrl.slice("http://".length)}`;
    }

    if (!livekitUrl.startsWith("wss://") && !livekitUrl.startsWith("ws://")) {
      return jsonResponse(
        {
          error: `LIVEKIT_URL must be a valid wss:// LiveKit server URL (received "${livekitUrl}").`,
        },
        200
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      roomName?: string;
      participantIdentity?: string;
      participantName?: string;
    };

    const roomName = (body.roomName ?? "").trim();
    const participantIdentity = (body.participantIdentity ?? "").trim();
    const participantName = (
      body.participantName ??
      participantIdentity ??
      "MyChat User"
    ).trim();

    if (!roomName || !participantIdentity) {
      return jsonResponse(
        {
          error:
            "roomName and participantIdentity are required to join LiveKit.",
        },
        200
      );
    }

    const token = await createLiveKitJwt({
      apiKey,
      apiSecret,
      roomName,
      participantIdentity,
      participantName,
    });

    return jsonResponse({ token, url: livekitUrl }, 200);
  } catch (err) {
    console.error("livekit-token error:", err);
    return jsonResponse(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate LiveKit access token.",
      },
      200
    );
  }
});
