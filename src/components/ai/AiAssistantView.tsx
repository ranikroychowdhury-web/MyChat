import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Bot, Check, Copy, Loader2, RotateCcw, Send, Sparkles } from 'lucide-react';
import { askMyChatAi } from '../../services/aiService';
import type { AiChatMessage, UserProfile } from '../../types';
import { UserAvatar } from '../common/UserAvatar';

const QUICK_PROMPTS = [
  'How do I upload my DP?',
  'Fix mic/camera on phone',
  'Invite friends to my server',
  'Install MyChat as an app on mobile',
];

interface AiAssistantViewProps {
  currentUser: UserProfile;
  isSupabaseSession: boolean;
}

const WELCOME_AI_MESSAGE: AiChatMessage = {
  id: 'ai-welcome',
  role: 'assistant',
  content:
    'Hi! I’m **MyChat AI** (powered by Gemini). Ask me anything about MyChat — like uploading your DP or server icon, inviting friends, fixing mic/camera permissions, installing the PWA — or ask general questions and message drafts!',
  createdAt: 'Now',
};

export function AiAssistantView({
  currentUser,
  isSupabaseSession,
}: AiAssistantViewProps) {
  const [messages, setMessages] = useState<AiChatMessage[]>([WELCOME_AI_MESSAGE]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const activeRequestAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  useEffect(() => {
    return () => {
      activeRequestAbortRef.current?.abort();
    };
  }, []);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;

    setError(null);
    const nowLabel = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userTurn: AiChatMessage = {
      id: `ai-u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: nowLabel,
    };

    const nextHistory = [...messages, userTurn];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    const controller = new AbortController();
    activeRequestAbortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 25000);

    try {
      if (!isSupabaseSession) {
        throw new Error(
          'Sign in to your MyChat account to chat with the Gemini-powered MyChat AI.'
        );
      }

      const apiHistory = nextHistory.filter((m) => m.id !== WELCOME_AI_MESSAGE.id);
      const reply = await askMyChatAi({
        messages: apiHistory,
        userName: currentUser.displayName,
        signal: controller.signal,
      });

      const assistantTurn: AiChatMessage = {
        id: `ai-a-${Date.now()}`,
        role: 'assistant',
        content: reply,
        createdAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };

      setMessages((prev) => [...prev, assistantTurn]);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('MyChat AI timed out after 25 seconds. Please try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to reach MyChat AI.');
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (activeRequestAbortRef.current === controller) {
        activeRequestAbortRef.current = null;
      }
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const copyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore clipboard fallback errors
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#161324]">
      {/* Top Info & Quick Prompt Chips */}
      <div className="border-b border-violet-500/15 bg-[#141120] px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-violet-200">
              <Sparkles className="h-3 w-3 text-fuchsia-400" />
              Gemini 3.5 Flash-Lite
            </span>
            <span className="text-xs text-zinc-400">
              Your built-in MyChat guide & writing assistant
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setMessages([WELCOME_AI_MESSAGE]);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/20 bg-[#1b172c] px-2.5 py-1 text-xs font-medium text-zinc-300 transition hover:border-violet-400/40 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            New Chat
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={sending}
              onClick={() => void sendPrompt(chip)}
              className="rounded-full border border-violet-500/25 bg-[#1b172c] px-3 py-1 text-xs font-medium text-violet-200 transition hover:border-violet-400 hover:bg-violet-600/25 hover:text-white disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation Stream */}
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5">
        {messages.map((msg) => {
          const isAssistant = msg.role === 'assistant';
          return (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${isAssistant ? '' : 'flex-row-reverse'}`}
            >
              {isAssistant ? (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white shadow-md shadow-violet-700/30">
                  <Bot className="h-4 w-4" />
                </div>
              ) : (
                <UserAvatar user={currentUser} size="md" showStatus={false} />
              )}

              <div
                className={`group relative max-w-2xl rounded-2xl border px-4 py-3 text-sm leading-relaxed ${
                  isAssistant
                    ? 'border-violet-500/20 bg-[#12101c] text-zinc-100'
                    : 'border-violet-400/30 bg-gradient-to-br from-violet-600/30 to-fuchsia-600/20 text-white'
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-4 text-[11px]">
                  <span className="font-semibold text-violet-300">
                    {isAssistant ? 'MyChat AI' : currentUser.displayName}
                  </span>
                  <span className="text-zinc-500">{msg.createdAt}</span>
                </div>
                <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                {isAssistant && (
                  <button
                    type="button"
                    onClick={() => void copyMessage(msg.id, msg.content)}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] text-zinc-400 opacity-0 transition hover:text-violet-200 group-hover:opacity-100"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white">
              <Bot className="h-4 w-4" />
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-violet-500/20 bg-[#12101c] px-4 py-3 text-xs text-violet-200">
              <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
              <span>MyChat AI is thinking...</span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="safe-area-bottom shrink-0 px-4 pt-1"
        style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
      >
        {error && (
          <div className="mb-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="flex items-center gap-2 rounded-2xl border border-violet-500/25 bg-[#110e1b] px-3.5 py-2 shadow-inner focus-within:border-violet-400/60">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask MyChat AI anything..."
            className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md shadow-violet-700/30 transition hover:brightness-110 disabled:opacity-50"
            title="Send to MyChat AI"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
