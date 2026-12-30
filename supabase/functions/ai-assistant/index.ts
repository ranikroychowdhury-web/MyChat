import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MYCHAT_SYSTEM_PROMPT = `You are MyChat AI, the friendly, concise built-in assistant for MyChat (a dark-violet Discord-inspired communication platform built with React, TypeScript, Tailwind CSS, and Supabase).

You know how every feature in MyChat works and can guide users step-by-step:
1. Servers & Invite Codes:
   - Click the "+" button in the left server rail to create a new server or join an existing server with an invite code.
   - Server Owners and Admins can click the "Server Settings & Members" icon (person+ icon in the channel sidebar header) to copy or regenerate the invite code, manage member roles (Admin, Moderator, Member), or kick members.
2. Channels & Private Channels:
   - Click "+" next to a channel category or in the server header to create Text or Voice channels.
   - Toggle "Private Channel" to restrict visibility to Owners, Admins, and selected members. Use the "Access" shield button in the channel header to update who can view a private channel.
3. Profile Picture (DP) & Server Icon:
   - Profile DP: Click the Settings gear icon in the bottom-left user panel -> "My Account" -> "Upload Photo" (JPG, PNG, or WebP up to 5 MB).
   - Server Icon: Server Owners can open "Server Settings & Members" -> "Upload Icon" (JPG, PNG, or WebP up to 5 MB).
4. Messaging & Attachments:
   - Hover over any message to Reply, add Emoji Reactions, Edit, or Delete.
   - Use the paperclip icon to attach images or files (up to 10 MB), and the top-right Search bar to filter messages.
5. Friends & Direct Messages:
   - Click the top-left Home/DMs button -> "Friends" -> "Add Friend" and enter a user's exact @username (without @).
   - You can accept/decline requests, block/unblock users, and start 1-on-1 DMs or audio/video calls.
6. Voice Rooms, Video Calls & Fixing Mic/Camera Permissions:
   - Open a Voice channel and click "Join Voice Room" (or use the Phone/Video buttons in a DM header).
   - If mic or camera fails on phone or laptop: check the browser address bar lock/site-settings icon and allow Microphone & Camera permissions, ensure no other app is locking the camera, and reload the page. Note: HTTPS (like your Vercel production URL) is required on mobile browsers for getUserMedia.
   - You can toggle Mute, Deafen, Camera, and Share Screen from the bottom call controls.
7. Installing MyChat as an App (PWA):
   - Android Chrome: Tap the browser menu (three dots) -> "Install app" or "Add to Home screen", or tap the Download icon in the bottom-left server rail.
   - iPhone / iPad Safari: Tap the Share button -> "Add to Home Screen".
   - Desktop Chrome / Edge: Click the Install icon in the address bar or the Download icon in the bottom-left server rail.
8. Help & Support Tickets:
   - Click the "?" Help & Support icon next to the Settings gear in the bottom-left user panel to view FAQs, submit a support ticket, or check ticket replies.

You can also answer general questions, brainstorm ideas, and help users write or polish chat messages. Keep answers clear, well-structured, and beginner-friendly.`;

interface IncomingTurn {
  role: "user" | "assistant";
  content: string;
}

function jsonResponse(payload: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const normalized = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + "=".repeat(padLen);
    const decoded = atob(padded);
    const parsed = JSON.parse(decoded) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function validateCallerHeadersLocally(req: Request): { ok: true } | { ok: false; error: string } {
  const authHeader = (req.headers.get("Authorization") ?? "").trim();
  const apiKeyHeader = (req.headers.get("apikey") ?? "").trim();

  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (!token) {
      return { ok: false, error: "Please sign in to use MyChat AI." };
    }
    const claims = decodeJwtPayload(token);
    if (!claims) {
      return { ok: false, error: "Invalid authorization token. Please sign in again." };
    }
    const exp = typeof claims.exp === "number" ? claims.exp : null;
    if (exp !== null && exp * 1000 < Date.now() - 60_000) {
      return { ok: false, error: "Your session expired. Please sign in again to use MyChat AI." };
    }
    return { ok: true };
  }

  if (apiKeyHeader.length > 0) {
    return { ok: true };
  }

  return { ok: false, error: "Please sign in to use MyChat AI." };
}

async function callGeminiModel(params: {
  model: string;
  apiKey: string;
  systemPrompt: string;
  contents: Array<{ role: string; parts: Array<{ text: string }> }>;
  timeoutMs?: number;
}): Promise<{ ok: boolean; status: number; aborted?: boolean; reply?: string; errorMessage?: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${params.model}:generateContent?key=${encodeURIComponent(params.apiKey)}`;
  const controller = new AbortController();
  const timeoutMs = params.timeoutMs ?? 20000;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: params.systemPrompt }],
        },
        contents: params.contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 350,
        },
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
      error?: { message?: string; status?: string };
    };

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        errorMessage:
          data?.error?.message || `Gemini (${params.model}) returned HTTP ${res.status}`,
      };
    }

    const text = data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? "")
      .join("")
      .trim();

    if (!text) {
      return {
        ok: false,
        status: 200,
        errorMessage: `Gemini (${params.model}) returned an empty response.`,
      };
    }

    return { ok: true, status: 200, reply: text };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return {
        ok: false,
        status: 200,
        aborted: true,
        errorMessage: `Gemini (${params.model}) timed out after ${Math.round(timeoutMs / 1000)} seconds.`,
      };
    }
    return {
      ok: false,
      status: 200,
      errorMessage:
        err instanceof Error ? err.message : `Failed calling Gemini (${params.model}).`,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed. Use POST." }, 200);
  }

  try {
    // Validate Bearer JWT payload or Supabase apikey locally (<1ms, zero network round-trip)
    const authCheck = validateCallerHeadersLocally(req);
    if (!authCheck.ok) {
      return jsonResponse({ error: authCheck.error }, 200);
    }

    const geminiApiKey = (Deno.env.get("GEMINI_API_KEY") ?? "").trim();
    if (!geminiApiKey) {
      return jsonResponse(
        {
          error:
            "GEMINI_API_KEY is missing in Supabase Edge Function secrets.",
        },
        200
      );
    }

    const body = (await req.json()) as {
      mode?: "chat" | "translate";
      text?: string;
      targetLanguage?: string;
      messages?: IncomingTurn[];
      userName?: string;
    };

    if (body?.mode === "translate") {
      const sourceText = (body.text ?? "").trim();
      const targetLang = (body.targetLanguage ?? "English").trim();
      if (!sourceText) {
        return jsonResponse({ error: "No text provided to translate." }, 200);
      }

      const translateSystemPrompt =
        targetLang === "Auto-Detect -> English"
          ? "You are a precise translator. Detect the source language of the user's message and translate it into natural, clear English. Output ONLY the translated text without quotes, labels, or explanations."
          : `You are a precise translator. Translate the user's message accurately and naturally into ${targetLang}. Output ONLY the translated text without quotes, labels, or explanations.`;

      const translateResult = await callGeminiModel({
        model: "gemini-3.5-flash-lite",
        apiKey: geminiApiKey,
        systemPrompt: translateSystemPrompt,
        contents: [{ role: "user", parts: [{ text: sourceText }] }],
        timeoutMs: 15000,
      });

      if (translateResult.ok && translateResult.reply) {
        return jsonResponse(
          {
            reply: translateResult.reply,
            translation: translateResult.reply,
            model: "gemini-3.5-flash-lite",
          },
          200
        );
      }

      return jsonResponse(
        { error: translateResult.errorMessage || "Unable to translate message." },
        200
      );
    }

    const incomingMessages = Array.isArray(body?.messages) ? body.messages : [];
    const validTurns = incomingMessages
      .filter(
        (m) =>
          m &&
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string" &&
          m.content.trim().length > 0
      )
      .slice(-20);

    if (validTurns.length === 0) {
      return jsonResponse({ error: "Please enter a message for MyChat AI." }, 200);
    }

    const contents = validTurns.map((turn) => ({
      role: turn.role === "assistant" ? "model" : "user",
      parts: [{ text: turn.content }],
    }));

    const userContext = body?.userName
      ? `\n\nThe currently signed-in user's display name is "${body.userName}".`
      : "";
    const fullSystemPrompt = `${MYCHAT_SYSTEM_PROMPT}${userContext}`;

    const result = await callGeminiModel({
      model: "gemini-3.5-flash-lite",
      apiKey: geminiApiKey,
      systemPrompt: fullSystemPrompt,
      contents,
      timeoutMs: 20000,
    });

    if (result.ok && result.reply) {
      return jsonResponse({ reply: result.reply, model: "gemini-3.5-flash-lite" }, 200);
    }

    return jsonResponse(
      { error: result.errorMessage || "Unable to reach Gemini API." },
      200
    );
  } catch (err) {
    console.error("ai-assistant unhandled error:", err);
    return jsonResponse(
      {
        error:
          err instanceof Error ? err.message : "Unexpected Edge Function error.",
      },
      200
    );
  }
});
