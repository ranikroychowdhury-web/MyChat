import { supabase } from '../lib/supabase';
import type { AiChatMessage } from '../types';

export async function askMyChatAi(params: {
  messages: AiChatMessage[];
  userName?: string;
  signal?: AbortSignal;
}): Promise<string> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

  if (!supabase || !supabaseUrl || !supabaseAnonKey) {
    throw new Error('Supabase is not configured. Please sign in to use MyChat AI.');
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  const payload = {
    messages: params.messages.map((m) => ({
      role: m.role,
      content: m.content,
    })),
    userName: params.userName,
  };

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 25000);

  const forwardAbort = () => controller.abort();
  params.signal?.addEventListener('abort', forwardAbort);

  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/ai-assistant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
        ...(session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : {}),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as {
      reply?: string;
      error?: string;
    };

    if (!res.ok) {
      throw new Error(data?.error || `MyChat AI returned HTTP ${res.status}.`);
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    if (!data?.reply) {
      throw new Error('MyChat AI returned an empty response.');
    }

    return data.reply;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('MyChat AI timed out after 25 seconds. Please try again.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
    params.signal?.removeEventListener('abort', forwardAbort);
  }
}

export const TRANSLATE_LANGUAGES = [
  'Auto-Detect -> English',
  'English',
  'Hindi',
  'Bengali',
  'Spanish',
  'French',
  'Japanese',
  'Arabic',
] as const;

export async function translateMessageWithAi(params: {
  text: string;
  targetLanguage: string;
}): Promise<string> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

  if (!supabase || !supabaseUrl || !supabaseAnonKey) {
    throw new Error('Sign in with Supabase to use AI Message Translation.');
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 20000);

  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/ai-assistant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
        ...(session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : {}),
      },
      body: JSON.stringify({
        mode: 'translate',
        text: params.text,
        targetLanguage: params.targetLanguage,
      }),
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as {
      translation?: string;
      reply?: string;
      error?: string;
    };

    if (!res.ok) {
      throw new Error(data?.error || `Translation failed (HTTP ${res.status}).`);
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    const result = (data?.translation ?? data?.reply ?? '').trim();
    if (!result) {
      throw new Error('Empty translation returned.');
    }
    return result;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Translation timed out. Please try again.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
