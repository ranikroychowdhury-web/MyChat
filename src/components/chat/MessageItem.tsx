import { useState } from 'react';
import {
  Bookmark,
  Check,
  CornerUpLeft,
  Download,
  ExternalLink,
  FileText,
  Flame,
  Image as ImageIcon,
  Languages,
  Loader2,
  Pencil,
  Pin,
  PinOff,
  SmilePlus,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { ChatMessage, Poll, UserProfile } from '../../types';
import { QUICK_EMOJIS } from '../../data/mockData';
import { GAME_STATUS_PRESETS, normalizeGameStatusState } from '../../data/gameStatus';
import { extractStickerId, getStickerById } from '../../data/stickers';
import { botToUserProfile, getServerBotById } from '../../data/serverBots';
import { extractPollId, isBotPollToken } from '../../services/pollService';
import {
  TRANSLATE_LANGUAGES,
  translateMessageWithAi,
} from '../../services/aiService';
import { parseBotMessageToken } from '../../utils/botEngine';
import { parseSquadPingMessage } from '../../utils/squadPing';
import { isUserMentionedInContent, MENTION_TOKEN_REGEX } from '../../utils/mentions';
import { parseVoiceMessageToken } from '../../utils/voiceMessage';
import {
  formatChatTimestampWithPreference,
  useUserPreferences,
} from '../../utils/userPreferences';
import { GameStatusBadge } from '../common/GameStatusBadge';
import { getRoleUsernameClass, RoleBadge } from '../common/RoleBadge';
import { UserAvatar } from '../common/UserAvatar';
import { BotEmbedCard } from './BotEmbedCard';
import { PollCard } from './PollCard';
import { StickerArtwork } from './StickerArtwork';
import { VoiceMessageCard } from './VoiceMessageCard';
import { cn } from '../../lib/cn';

interface MessageItemProps {
  message: ChatMessage;
  author: UserProfile;
  currentUserId: string;
  currentUser?: Pick<UserProfile, 'id' | 'username' | 'displayName'>;
  mentionUsers?: UserProfile[];
  repliedMessage?: ChatMessage;
  repliedAuthor?: UserProfile;
  pollsById?: Record<string, Poll>;
  isOwnMessage: boolean;
  canDelete: boolean;
  canPin?: boolean;
  isPinned?: boolean;
  isBookmarked?: boolean;
  isHighlighted?: boolean;
  compactMode: boolean;
  onReply: (message: ChatMessage) => void;
  onEdit: (messageId: string, content: string) => Promise<void> | void;
  onDelete: (messageId: string) => Promise<void> | void;
  onTogglePin?: (messageId: string, nextPinned: boolean) => Promise<void> | void;
  onToggleBookmark?: (message: ChatMessage) => void;
  onViewProfile?: (user: UserProfile) => void;
  onToggleReaction: (messageId: string, emoji: string) => Promise<void> | void;
  onVotePoll?: (
    pollId: string,
    optionId: string,
    allowMultiple: boolean
  ) => Promise<void> | void;
  onJoinVoiceChannel?: (voiceChannelId: string, serverId?: string) => void;
}

export function MessageItem({
  message,
  author,
  currentUserId,
  currentUser,
  mentionUsers = [],
  repliedMessage,
  repliedAuthor,
  pollsById = {},
  isOwnMessage,
  canDelete,
  canPin = false,
  isPinned = false,
  isBookmarked = false,
  isHighlighted = false,
  compactMode,
  onReply,
  onEdit,
  onDelete,
  onTogglePin,
  onToggleBookmark,
  onViewProfile,
  onToggleReaction,
  onVotePoll,
  onJoinVoiceChannel,
}: MessageItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [translateMenuOpen, setTranslateMenuOpen] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [activeTranslationLang, setActiveTranslationLang] = useState<string | null>(null);
  const [translationsCache, setTranslationsCache] = useState<Record<string, string>>({});
  const userPrefs = useUserPreferences();
  const formattedCreatedAt = formatChatTimestampWithPreference(
    message.createdAt,
    userPrefs.timeFormat,
    message.createdAtIso
  );

  const safeContent = typeof message.content === 'string' ? message.content : '';
  const pollId = extractPollId(safeContent);
  const isBotPoll = isBotPollToken(safeContent);
  const poll = pollId ? pollsById[pollId] : undefined;
  const stickerId = extractStickerId(safeContent);
  const sticker = stickerId ? getStickerById(stickerId) : undefined;
  const squadPing = parseSquadPingMessage(safeContent);
  const voiceMsg = parseVoiceMessageToken(safeContent);
  const botMsg = parseBotMessageToken(safeContent);
  const isSpecialPayload = Boolean(pollId || sticker || squadPing || voiceMsg || botMsg);
  const isCurrentUserMentioned =
    !isSpecialPayload && !isOwnMessage && isUserMentionedInContent(safeContent, currentUser);

  const isBotMessage = Boolean(botMsg || isBotPoll);
  const displayAuthor = botMsg
    ? botToUserProfile(getServerBotById(botMsg.botId))
    : isBotPoll
      ? botToUserProfile(getServerBotById('mychat-bot'))
      : author;

  const saveEdit = async () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== message.content) {
      await onEdit(message.id, trimmed);
    }
    setIsEditing(false);
  };

  const handleSelectTranslationLanguage = async (lang: string) => {
    setTranslateMenuOpen(false);
    setTranslateError(null);

    if (translationsCache[lang]) {
      setActiveTranslationLang(lang);
      return;
    }

    setTranslating(true);
    try {
      const translated = await translateMessageWithAi({
        text: message.content,
        targetLanguage: lang,
      });
      setTranslationsCache((prev) => ({ ...prev, [lang]: translated }));
      setActiveTranslationLang(lang);
    } catch (err) {
      setTranslateError(
        err instanceof Error ? err.message : 'Unable to translate message.'
      );
    } finally {
      setTranslating(false);
    }
  };

  const replyPreview = (() => {
    if (!repliedMessage) return '';
    const repBot = parseBotMessageToken(repliedMessage.content);
    if (repBot) return repBot.title;
    if (extractPollId(repliedMessage.content)) return 'Poll';
    if (parseVoiceMessageToken(repliedMessage.content)) return 'Voice message';
    if (parseSquadPingMessage(repliedMessage.content)) return 'Squad Lobby Call';
    const repStickerId = extractStickerId(repliedMessage.content);
    if (repStickerId) {
      return `Sticker: ${getStickerById(repStickerId)?.label ?? 'Sticker'}`;
    }
    return repliedMessage.content;
  })();

  const renderMessageContentWithMentions = (text: string) => {
    const knownTokens = new Set<string>(['everyone']);
    for (const member of mentionUsers) {
      if (member.username) knownTokens.add(member.username.toLowerCase());
      if (member.displayName && !/\s/.test(member.displayName)) {
        knownTokens.add(member.displayName.toLowerCase());
      }
    }
    if (currentUser?.username) knownTokens.add(currentUser.username.toLowerCase());

    const parts = text.split(MENTION_TOKEN_REGEX);
    return parts.map((part, idx) => {
      if (!part.startsWith('@') || part.length < 2) {
        return <span key={idx}>{part}</span>;
      }
      const handle = part.slice(1).toLowerCase();
      const isKnownOrWord = knownTokens.has(handle) || handle.length >= 2;
      if (!isKnownOrWord) {
        return <span key={idx}>{part}</span>;
      }
      const highlightsMe =
        handle === 'everyone' ||
        handle === currentUser?.username?.toLowerCase() ||
        handle === currentUser?.displayName?.toLowerCase();

      return (
        <span
          key={idx}
          className={cn(
            'mx-0.5 inline-flex items-center rounded-md border px-1.5 py-0.5 text-xs font-semibold leading-none transition',
            highlightsMe
              ? 'border-[#c77dff]/70 bg-[#9D4EDD]/35 text-white shadow-[0_0_12px_rgba(157,78,221,0.45)]'
              : 'border-[#9D4EDD]/45 bg-[#9D4EDD]/20 text-[#e0aaff]'
          )}
        >
          {part}
        </span>
      );
    });
  };

  return (
    <div
      id={`chat-msg-${message.id}`}
      tabIndex={0}
      className={cn(
        'group relative w-full max-w-full min-w-0 rounded-xl px-2.5 transition hover:bg-[#1b172a]/70 focus:outline-none sm:px-3',
        isCurrentUserMentioned &&
          'border-l-2 border-[#9D4EDD] bg-[#9D4EDD]/[0.09] hover:bg-[#9D4EDD]/[0.14]',
        isHighlighted &&
          'bg-[#9D4EDD]/25 ring-2 ring-[#9D4EDD] shadow-[0_0_24px_rgba(157,78,221,0.45)]',
        compactMode ? 'py-1.5' : 'py-2.5'
      )}
    >
      {/* Reply Reference */}
      {repliedMessage && (
        <div className="mb-1.5 ml-8 flex min-w-0 items-center gap-2 overflow-hidden text-xs text-zinc-400 sm:ml-11">
          <div className="h-3 w-4 rounded-tl-md border-l-2 border-t-2 border-violet-500/40" />
          <span className="font-semibold text-violet-300">
            {repliedAuthor?.displayName ?? 'User'}
          </span>
          <span className="max-w-md truncate text-zinc-400/90">{replyPreview}</span>
        </div>
      )}

      <div className="flex min-w-0 max-w-full items-start gap-2.5 sm:gap-3">
        {onViewProfile ? (
          <button
            type="button"
            onClick={() => onViewProfile(displayAuthor)}
            title={`View ${displayAuthor.displayName}'s profile`}
            className="shrink-0 rounded-full transition hover:opacity-90 focus:outline-none"
          >
            <UserAvatar user={displayAuthor} size={compactMode ? 'sm' : 'md'} />
          </button>
        ) : (
          <UserAvatar user={displayAuthor} size={compactMode ? 'sm' : 'md'} />
        )}

        <div className="min-w-0 max-w-full flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {onViewProfile ? (
              <button
                type="button"
                onClick={() => onViewProfile(displayAuthor)}
                className={cn(
                  'text-left text-sm font-semibold hover:underline',
                  isBotMessage ? 'text-white' : getRoleUsernameClass(author.role)
                )}
              >
                {displayAuthor.displayName}
              </button>
            ) : (
              <span
                className={cn(
                  'text-sm font-semibold',
                  isBotMessage ? 'text-white' : getRoleUsernameClass(author.role)
                )}
              >
                {displayAuthor.displayName}
              </span>
            )}
            {isBotMessage ? (
              <span className="inline-flex items-center rounded border border-[#9D4EDD]/75 bg-[#9D4EDD]/25 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#e0aaff] shadow-[0_0_10px_rgba(157,78,221,0.45)]">
                BOT
              </span>
            ) : (
              <>
                <RoleBadge role={author.role} />
                <GameStatusBadge user={author} compact />
              </>
            )}
            <span className="text-[11px] text-zinc-500">{formattedCreatedAt}</span>
            {message.edited && <span className="text-[10px] text-zinc-500">(edited)</span>}
            {isPinned && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[#9D4EDD]/45 bg-[#9D4EDD]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#e0aaff]">
                <Pin className="h-2.5 w-2.5" />
                Pinned
              </span>
            )}
          </div>

          {isEditing ? (
            <div className="mt-1.5 space-y-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void saveEdit();
                  if (e.key === 'Escape') {
                    setDraft(message.content);
                    setIsEditing(false);
                  }
                }}
                autoFocus
                className="w-full rounded-lg border border-violet-500/40 bg-[#0d0b14] px-3 py-1.5 text-sm text-zinc-100 focus:outline-none"
              />
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => void saveEdit()}
                  className="inline-flex items-center gap-1 rounded-md bg-violet-600 px-2.5 py-1 font-medium text-white hover:bg-violet-500"
                >
                  <Check className="h-3.5 w-3.5" /> Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraft(message.content);
                    setIsEditing(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-zinc-800 px-2.5 py-1 text-zinc-300 hover:bg-zinc-700"
                >
                  <X className="h-3.5 w-3.5" /> Cancel
                </button>
              </div>
            </div>
          ) : sticker ? (
            <div className="mt-1.5">
              <StickerArtwork sticker={sticker} size="lg" />
            </div>
          ) : pollId ? (
            poll && onVotePoll ? (
              <PollCard
                poll={poll}
                currentUserId={currentUserId}
                onVote={onVotePoll}
              />
            ) : (
              <div className="mt-1.5 inline-flex items-center gap-2 rounded-xl border border-violet-500/20 bg-[#120f1e] px-3 py-2 text-xs text-zinc-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-400" />
                Loading poll...
              </div>
            )
          ) : squadPing ? (
            <div className="mt-2 w-full min-w-0 max-w-md overflow-hidden rounded-2xl border border-[#9D4EDD]/50 bg-gradient-to-br from-[#1E1B2E] via-[#171424] to-[#121218] p-3.5 shadow-[0_0_24px_rgba(157,78,221,0.18)]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#c77dff]">
                    <Flame className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>Squad Lobby Call</span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-white">
                    🔥 {squadPing.hostName} started a squad lobby — Tap to join Voice Lobby!
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#9D4EDD]/35 bg-[#121218] px-2 py-0.5 font-medium text-purple-200">
                      <Volume2 className="h-3 w-3 text-[#9D4EDD]" />
                      {squadPing.voiceChannelName}
                    </span>
                    {(squadPing.note || squadPing.customStatus) && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/25 bg-[#121218] px-2 py-0.5 text-zinc-200">
                        <span
                          className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            GAME_STATUS_PRESETS[
                              normalizeGameStatusState(squadPing.statusState)
                            ].dotClass
                          )}
                        />
                        {squadPing.note || squadPing.customStatus}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {onJoinVoiceChannel && (
                <button
                  type="button"
                  onClick={() =>
                    onJoinVoiceChannel(squadPing.voiceChannelId, squadPing.serverId || undefined)
                  }
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#9D4EDD] px-3.5 py-2 text-xs font-bold text-white shadow-[0_0_18px_rgba(157,78,221,0.45)] transition hover:brightness-110 active:scale-[0.99]"
                >
                  <Volume2 className="h-4 w-4" />
                  Join Voice
                </button>
              )}
            </div>
          ) : botMsg ? (
            <BotEmbedCard
              payload={botMsg}
              canSpinAgain={isOwnMessage || canDelete}
              onSpinAgain={(nextContent) => onEdit(message.id, nextContent)}
            />
          ) : voiceMsg ? (
            <VoiceMessageCard
              payload={voiceMsg}
              fallbackAudioUrl={message.attachments?.[0]?.url}
              storagePath={voiceMsg.storagePath || message.attachments?.[0]?.path}
            />
          ) : (
            <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-200">
              {renderMessageContentWithMentions(safeContent)}
            </p>
          )}

          {/* AI Translation Sub-Card */}
          {translating && (
            <div className="mt-2 inline-flex items-center gap-2 rounded-xl border border-violet-500/20 bg-violet-500/10 px-3 py-1.5 text-xs text-violet-200">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-400" />
              <span>Translating message...</span>
            </div>
          )}

          {translateError && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-200">
              <span>{translateError}</span>
              <button
                type="button"
                onClick={() => setTranslateError(null)}
                className="text-rose-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {activeTranslationLang && translationsCache[activeTranslationLang] && (
            <div className="mt-2 w-full min-w-0 max-w-xl overflow-hidden rounded-xl border border-violet-500/25 bg-violet-950/35 px-3 py-2 text-xs">
              <div className="mb-1 flex items-center justify-between gap-3 text-[11px] text-violet-300">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Languages className="h-3 w-3" />
                  Translated to {activeTranslationLang}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTranslationLang(null)}
                  className="font-medium text-zinc-400 hover:text-white"
                >
                  Hide
                </button>
              </div>
              <p className="whitespace-pre-wrap break-words text-zinc-100">
                {translationsCache[activeTranslationLang]}
              </p>
            </div>
          )}

          {/* Attachments */}
          {!voiceMsg && message.attachments && message.attachments.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-2.5">
              {message.attachments.map((att) =>
                att.type === 'image' ? (
                  <div
                    key={att.id}
                    className="w-full max-w-64 overflow-hidden rounded-xl border border-violet-500/20 bg-[#12101a]"
                  >
                    {att.url ? (
                      <a href={att.url} target="_blank" rel="noreferrer" className="block">
                        <img
                          src={att.url}
                          alt={att.name}
                          className="max-h-56 w-full object-cover transition hover:opacity-95"
                        />
                      </a>
                    ) : (
                      <div
                        className={cn(
                          'flex h-32 items-center justify-center bg-gradient-to-br',
                          att.previewGradient || 'from-violet-600/30 to-purple-800/30'
                        )}
                      >
                        <ImageIcon className="h-8 w-8 text-violet-200/80" />
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <span className="truncate font-medium text-zinc-200">{att.name}</span>
                      <span className="flex shrink-0 items-center gap-1.5 text-[10px] text-zinc-400">
                        {att.size}
                        {att.url && (
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-violet-300 hover:text-white"
                            title="Open image"
                          >
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </span>
                    </div>
                  </div>
                ) : (
                  <a
                    key={att.id}
                    href={att.url || '#'}
                    target={att.url ? '_blank' : undefined}
                    rel={att.url ? 'noreferrer' : undefined}
                    download={att.url ? att.name : undefined}
                    onClick={(e) => {
                      if (!att.url) e.preventDefault();
                    }}
                    className="flex w-full max-w-full min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-violet-500/20 bg-[#12101a] px-3 py-2.5 transition hover:border-violet-400/40 sm:w-auto"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="max-w-[180px] truncate text-xs font-medium text-zinc-200">
                        {att.name}
                      </p>
                      <p className="text-[10px] text-zinc-400">{att.size}</p>
                    </div>
                    {att.url && <Download className="h-4 w-4 text-violet-300" />}
                  </a>
                )
              )}
            </div>
          )}

          {/* Reactions */}
          {(message.reactions ?? []).length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(message.reactions ?? []).map((reaction) => (
                <button
                  key={reaction.emoji}
                  type="button"
                  onClick={() => void onToggleReaction(message.id, reaction.emoji)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition',
                    reaction.reactedByMe
                      ? 'border-violet-400/50 bg-violet-500/20 text-violet-100'
                      : 'border-violet-500/15 bg-[#14111f] text-zinc-300 hover:border-violet-500/35'
                  )}
                >
                  <span>{reaction.emoji}</span>
                  <span className="text-[11px] font-medium">{reaction.count}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Hover / Tap Action Toolbar */}
      <div className="absolute -top-3 right-3 hidden items-center gap-0.5 rounded-xl border border-violet-500/25 bg-[#151221] p-1 shadow-lg group-hover:flex group-focus-within:flex">
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setTranslateMenuOpen(false);
              setPickerOpen((v) => !v);
            }}
            title="Add Reaction"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-violet-500/20 hover:text-violet-200"
          >
            <SmilePlus className="h-4 w-4" />
          </button>
          {pickerOpen && (
            <div className="absolute right-0 top-9 z-20 flex gap-1 rounded-xl border border-violet-500/25 bg-[#181426] p-1.5 shadow-xl">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    void onToggleReaction(message.id, emoji);
                    setPickerOpen(false);
                  }}
                  className="rounded-lg p-1 text-sm hover:bg-violet-500/20"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        {!isSpecialPayload && message.content.trim().length > 0 && (
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setPickerOpen(false);
                setTranslateMenuOpen((v) => !v);
              }}
              title="Translate Message"
              className={cn(
                'rounded-lg p-1.5 transition hover:bg-violet-500/20 hover:text-violet-200',
                activeTranslationLang ? 'text-violet-300' : 'text-zinc-400'
              )}
            >
              <Languages className="h-4 w-4" />
            </button>
            {translateMenuOpen && (
              <div className="absolute right-0 top-9 z-30 w-48 overflow-hidden rounded-xl border border-violet-500/25 bg-[#181426] p-1.5 shadow-xl">
                <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Translate To
                </p>
                {TRANSLATE_LANGUAGES.map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => void handleSelectTranslationLanguage(lang)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs transition hover:bg-violet-500/20',
                      activeTranslationLang === lang
                        ? 'font-semibold text-violet-200'
                        : 'text-zinc-200'
                    )}
                  >
                    <span>{lang}</span>
                    {translationsCache[lang] && (
                      <Check className="h-3 w-3 text-emerald-400" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => onReply(message)}
          title="Reply"
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-violet-500/20 hover:text-violet-200"
        >
          <CornerUpLeft className="h-4 w-4" />
        </button>

        {isOwnMessage && !isSpecialPayload && (
          <button
            type="button"
            onClick={() => {
              setDraft(message.content);
              setIsEditing(true);
            }}
            title="Edit Message"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-violet-500/20 hover:text-violet-200"
          >
            <Pencil className="h-4 w-4" />
          </button>
        )}

        {onToggleBookmark && (
          <button
            type="button"
            onClick={() => onToggleBookmark(message)}
            title={isBookmarked ? 'Remove from Vault' : 'Save to Vault'}
            className={cn(
              'rounded-lg p-1.5 transition hover:bg-pink-500/20',
              isBookmarked ? 'text-pink-400' : 'text-zinc-400 hover:text-pink-300'
            )}
          >
            <Bookmark
              className={cn('h-4 w-4', isBookmarked && 'fill-current')}
            />
          </button>
        )}

        {canPin && onTogglePin && (
          <button
            type="button"
            onClick={() => void onTogglePin(message.id, !isPinned)}
            title={isPinned ? 'Unpin Message' : 'Pin Message'}
            className={cn(
              'rounded-lg p-1.5 transition hover:bg-violet-500/20',
              isPinned ? 'text-[#c77dff]' : 'text-zinc-400 hover:text-[#e0aaff]'
            )}
          >
            {isPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
          </button>
        )}

        {(isOwnMessage || canDelete) && (
          <button
            type="button"
            onClick={() => void onDelete(message.id)}
            title="Delete Message"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-500/20 hover:text-rose-300"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
