import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowUpRight,
  AtSign,
  BarChart2,
  Bot,
  ChevronDown,
  ChevronUp,
  Flame,
  Loader2,
  Mic,
  Paperclip,
  Pin,
  PinOff,
  Send,
  Smile,
  Sticker,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatMessage, Poll, PollOption, UserProfile } from '../../types';
import { QUICK_EMOJIS } from '../../data/mockData';
import { extractStickerId, formatStickerMessageToken, getStickerById } from '../../data/stickers';
import { extractPollId } from '../../services/pollService';
import {
  executeBotSlashCommand,
  parseBotMessageToken,
  SLASH_COMMAND_CATALOG,
  type BotSlashCommandSpec,
} from '../../utils/botEngine';
import { parseSquadPingMessage } from '../../utils/squadPing';
import {
  blobToDataUrl,
  convertAudioBlobToWav,
  encodePcmChunksToWav,
  formatVoiceDuration,
  formatVoiceMessageToken,
  MAX_VOICE_MESSAGE_SECONDS,
  parseVoiceMessageToken,
  pickSupportedAudioMimeType,
  VOICE_WAV_SAMPLE_RATE,
} from '../../utils/voiceMessage';
import { getUiStrings } from '../../utils/i18n';
import {
  matchesShortcut,
  useUserPreferences,
} from '../../utils/userPreferences';
import {
  BACK_DISMISS_OVERLAY_EVENT,
  pushBackHistoryGuard,
} from '../../hooks/useAndroidBackButton';
import { UserAvatar } from '../common/UserAvatar';
import { CreatePollModal } from '../modals/CreatePollModal';
import { MessageItem } from './MessageItem';
import { StickerPicker } from './StickerPicker';
import { cn } from '../../lib/cn';

interface ChatWindowProps {
  channelLabel: string;
  serverName?: string;
  welcomeSubtitle: string;
  messages: ChatMessage[];
  usersById: Record<string, UserProfile>;
  members?: UserProfile[];
  currentUserId: string;
  currentUserDisplayName?: string;
  canModerate?: boolean;
  canPin?: boolean;
  pinnedMessageIds?: string[];
  pinsExpanded?: boolean;
  onPinsExpandedChange?: (expanded: boolean) => void;
  jumpToMessageId?: string | null;
  onClearJumpToMessage?: () => void;
  searchQuery: string;
  compactMode: boolean;
  loading?: boolean;
  typingUsers?: string[];
  pollsById?: Record<string, Poll>;
  onTypingActivity?: (isTyping: boolean) => void;
  onSendMessage: (
    content: string,
    replyToId?: string,
    files?: File[]
  ) => Promise<void> | void;
  onSendVoiceMessage?: (params: {
    blob: Blob;
    durationSec: number;
    waveform: number[];
    replyToId?: string;
  }) => Promise<void> | void;
  onCreatePoll?: (params: {
    question: string;
    options: PollOption[];
    allowMultiple: boolean;
  }) => Promise<void> | void;
  onCreateBotPoll?: (params: {
    question: string;
    options: PollOption[];
    allowMultiple: boolean;
  }) => Promise<void> | void;
  onVotePoll?: (
    pollId: string,
    optionId: string,
    allowMultiple: boolean
  ) => Promise<void> | void;
  onPingSquad?: (note?: string) => Promise<void> | void;
  squadCooldownSeconds?: number;
  onJoinVoiceChannel?: (voiceChannelId: string, serverId?: string) => void;
  onEditMessage: (messageId: string, content: string) => Promise<void> | void;
  onDeleteMessage: (messageId: string) => Promise<void> | void;
  onTogglePin?: (messageId: string, nextPinned: boolean) => Promise<void> | void;
  bookmarkedMessageIds?: string[];
  onToggleBookmark?: (message: ChatMessage) => void;
  onViewProfile?: (user: UserProfile) => void;
  onToggleReaction: (messageId: string, emoji: string) => Promise<void> | void;
}

function getPinnedPreviewText(msg: ChatMessage): string {
  const bot = parseBotMessageToken(msg.content);
  if (bot) {
    if (bot.kind === 'wheel' && bot.wheelOptions && typeof bot.wheelWinnerIndex === 'number') {
      const win = bot.wheelOptions[bot.wheelWinnerIndex];
      return win ? `🎡 Spin the Wheel — Winner: ${win}` : '🎡 Spin the Wheel';
    }
    return bot.title;
  }
  if (extractPollId(msg.content)) return '📊 Interactive Poll';
  const squad = parseSquadPingMessage(msg.content);
  if (squad) return `🔥 ${squad.hostName} — Squad Lobby Call`;
  const voice = parseVoiceMessageToken(msg.content);
  if (voice) return `🎤 Voice message (${formatVoiceDuration(voice.durationSec)})`;
  const stId = extractStickerId(msg.content);
  if (stId) return `✨ Sticker: ${getStickerById(stId)?.label ?? 'Sticker'}`;
  const trimmed = (msg.content ?? '').trim();
  if (trimmed) return trimmed;
  const firstAtt = msg.attachments?.[0];
  return firstAtt ? `📎 ${firstAtt.name}` : 'Pinned message';
}

interface MentionCandidate {
  id: string;
  handle: string;
  displayName: string;
  subtitle: string;
  isEveryone?: boolean;
  user?: UserProfile;
}

function sampleWaveformFromHistory(samples: number[], targetCount = 24): number[] {
  if (samples.length === 0) {
    return Array.from({ length: targetCount }, (_, i) => 30 + ((i * 17) % 50));
  }
  const result: number[] = [];
  for (let i = 0; i < targetCount; i++) {
    const start = Math.floor((i * samples.length) / targetCount);
    const end = Math.max(start + 1, Math.floor(((i + 1) * samples.length) / targetCount));
    let maxVal = 20;
    for (let j = start; j < end && j < samples.length; j++) {
      if (samples[j] > maxVal) maxVal = samples[j];
    }
    result.push(Math.min(100, Math.max(18, Math.round(maxVal))));
  }
  return result;
}

export function ChatWindow({
  channelLabel,
  serverName,
  welcomeSubtitle,
  messages,
  usersById,
  members,
  currentUserId,
  currentUserDisplayName,
  canModerate = false,
  canPin,
  pinnedMessageIds = [],
  pinsExpanded: controlledPinsExpanded,
  onPinsExpandedChange,
  jumpToMessageId,
  onClearJumpToMessage,
  searchQuery,
  compactMode,
  loading = false,
  typingUsers = [],
  pollsById = {},
  onTypingActivity,
  onSendMessage,
  onSendVoiceMessage,
  onCreatePoll,
  onCreateBotPoll,
  onVotePoll,
  onPingSquad,
  squadCooldownSeconds = 0,
  onJoinVoiceChannel,
  onEditMessage,
  onDeleteMessage,
  onTogglePin,
  bookmarkedMessageIds = [],
  onToggleBookmark,
  onViewProfile,
  onToggleReaction,
}: ChatWindowProps) {
  const effectiveCanPin = canPin ?? canModerate;
  const [internalPinsExpanded, setInternalPinsExpanded] = useState(false);
  const pinsExpanded = controlledPinsExpanded ?? internalPinsExpanded;
  const setPinsExpanded = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const resolved = typeof next === 'function' ? next(pinsExpanded) : next;
      if (controlledPinsExpanded === undefined) {
        setInternalPinsExpanded(resolved);
      }
      onPinsExpandedChange?.(resolved);
    },
    [controlledPinsExpanded, onPinsExpandedChange, pinsExpanded]
  );
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const [input, setInput] = useState('');
  const [cursorPos, setCursorPos] = useState(0);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [emojiMenuOpen, setEmojiMenuOpen] = useState(false);
  const [stickerMenuOpen, setStickerMenuOpen] = useState(false);
  const [pollModalOpen, setPollModalOpen] = useState(false);

  const innerOverlayStateRef = useRef({
    pollModalOpen: false,
    stickerMenuOpen: false,
    emojiMenuOpen: false,
  });
  innerOverlayStateRef.current = {
    pollModalOpen,
    stickerMenuOpen,
    emojiMenuOpen,
  };

  useEffect(() => {
    const onBackDismiss = (e: Event) => {
      const s = innerOverlayStateRef.current;
      if (s.pollModalOpen) {
        e.preventDefault();
        setPollModalOpen(false);
        return;
      }
      if (s.stickerMenuOpen) {
        e.preventDefault();
        setStickerMenuOpen(false);
        return;
      }
      if (s.emojiMenuOpen) {
        e.preventDefault();
        setEmojiMenuOpen(false);
      }
    };
    window.addEventListener(BACK_DISMISS_OVERLAY_EVENT, onBackDismiss);
    return () => window.removeEventListener(BACK_DISMISS_OVERLAY_EVENT, onBackDismiss);
  }, []);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [sendingVoice, setSendingVoice] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<BlobPart[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingStartTsRef = useRef<number>(0);
  const recordingDiscardRef = useRef(false);
  const recordingSamplesRef = useRef<number[]>([]);
  const recordingAnalyserRef = useRef<AnalyserNode | null>(null);
  const recordingAudioCtxRef = useRef<AudioContext | null>(null);
  const recordingSourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const recordingHighpassRef = useRef<BiquadFilterNode | null>(null);
  const recordingCompressorRef = useRef<DynamicsCompressorNode | null>(null);
  const recordingProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const recordingSilenceGainRef = useRef<GainNode | null>(null);
  const recordingPcmChunksRef = useRef<Float32Array[]>([]);
  const recordingSampleRateRef = useRef<number>(48000);
  const recordingMimeRef = useRef<string>('audio/webm');
  const recordingFinalizedRef = useRef(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLTextAreaElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const userPrefs = useUserPreferences();
  const uiStrings = getUiStrings(userPrefs.appLanguage);
  const currentUser = usersById[currentUserId];

  const mentionPool = useMemo(() => {
    const raw =
      Array.isArray(members) && members.length > 0
        ? members
        : Object.values(usersById ?? {});
    const seen = new Set<string>();
    const list: UserProfile[] = [];
    for (const u of raw) {
      if (!u || !u.id || seen.has(u.id)) continue;
      seen.add(u.id);
      list.push(u);
    }
    return list;
  }, [members, usersById]);

  const membersById = useMemo(() => {
    const map: Record<string, UserProfile> = {};
    if (Array.isArray(members)) {
      for (const m of members) {
        if (m?.id) map[m.id] = m;
      }
    }
    return map;
  }, [members]);

  const activeMentionMatch = useMemo(() => {
    const beforeCursor = input.slice(0, cursorPos);
    const match = beforeCursor.match(/(?:^|\s)@([a-zA-Z0-9_.-]*)$/);
    if (!match) return null;
    const query = (match[1] ?? '').toLowerCase();
    const atOffset = beforeCursor.lastIndexOf('@');
    if (atOffset < 0) return null;
    return {
      startIdx: atOffset,
      endIdx: cursorPos,
      query,
    };
  }, [input, cursorPos]);

  const mentionCandidates = useMemo<MentionCandidate[]>(() => {
    if (!activeMentionMatch) return [];
    const q = activeMentionMatch.query;
    const candidates: MentionCandidate[] = [];

    if (!q || 'everyone'.includes(q)) {
      candidates.push({
        id: '__everyone__',
        handle: 'everyone',
        displayName: 'everyone',
        subtitle: 'Notify all members in this channel',
        isEveryone: true,
      });
    }

    for (const member of mentionPool) {
      const username = member.username || member.displayName || 'user';
      const cleanHandle = username.replace(/\s+/g, '_');
      const matches =
        !q ||
        cleanHandle.toLowerCase().includes(q) ||
        (member.displayName ?? '').toLowerCase().includes(q);
      if (matches) {
        candidates.push({
          id: member.id,
          handle: cleanHandle,
          displayName: member.displayName || cleanHandle,
          subtitle: `@${cleanHandle}`,
          user: member,
        });
      }
    }

    return candidates.slice(0, 8);
  }, [activeMentionMatch, mentionPool]);

  useEffect(() => {
    setMentionIndex(0);
  }, [activeMentionMatch?.query]);

  const activeSlashPrefix = useMemo(() => {
    if (isRecording || pendingFiles.length > 0 || slashDismissed) return null;
    if (!input.startsWith('/') || input.startsWith('//') || /\s/.test(input)) {
      return null;
    }
    return input.toLowerCase();
  }, [input, isRecording, pendingFiles.length, slashDismissed]);

  const slashCandidates = useMemo<BotSlashCommandSpec[]>(() => {
    if (activeSlashPrefix === null) return [];
    return SLASH_COMMAND_CATALOG.filter((item) => {
      if (item.requiresSquadPing && !onPingSquad) return false;
      if (item.command === '/poll' && !onCreateBotPoll && !onCreatePoll) return false;
      return item.command.startsWith(activeSlashPrefix);
    });
  }, [activeSlashPrefix, onCreateBotPoll, onCreatePoll, onPingSquad]);

  useEffect(() => {
    setSlashIndex(0);
  }, [activeSlashPrefix]);

  const normalizedQuery = (searchQuery ?? '').trim().toLowerCase();
  const safeMessages = Array.isArray(messages) ? messages : [];
  const visibleMessages = normalizedQuery
    ? safeMessages.filter((m) => (m.content ?? '').toLowerCase().includes(normalizedQuery))
    : safeMessages;

  const messagesById = safeMessages.reduce<Record<string, ChatMessage>>((acc, msg) => {
    acc[msg.id] = msg;
    return acc;
  }, {});

  const pinnedIdSet = useMemo(() => {
    const set = new Set<string>(pinnedMessageIds);
    for (const msg of safeMessages) {
      if (msg.pinned) set.add(msg.id);
    }
    return set;
  }, [pinnedMessageIds, safeMessages]);

  const bookmarkedIdSet = useMemo(
    () => new Set<string>(bookmarkedMessageIds),
    [bookmarkedMessageIds]
  );

  const pinnedMessages = useMemo(
    () => safeMessages.filter((m) => pinnedIdSet.has(m.id)).reverse(),
    [safeMessages, pinnedIdSet]
  );

  const jumpToMessageInStream = useCallback((messageId: string) => {
    if (!messageId) return;
    const scrollToEl = () => {
      const el = document.getElementById(`chat-msg-${messageId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return true;
      }
      return false;
    };

    if (!scrollToEl()) {
      window.setTimeout(() => {
        scrollToEl();
      }, 80);
    }

    setHighlightedMsgId(messageId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === messageId ? null : prev));
      highlightTimerRef.current = null;
    }, 2000);
  }, []);

  useEffect(() => {
    if (!jumpToMessageId) return;
    jumpToMessageInStream(jumpToMessageId);
    onClearJumpToMessage?.();
  }, [jumpToMessageId, jumpToMessageInStream, onClearJumpToMessage]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setPinsExpanded(false);
  }, [channelLabel]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [safeMessages.length, channelLabel]);

  const cleanupRecordingResources = useCallback(() => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (recordingProcessorRef.current) {
      recordingProcessorRef.current.onaudioprocess = null;
      try {
        recordingProcessorRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      recordingProcessorRef.current = null;
    }
    if (recordingSilenceGainRef.current) {
      try {
        recordingSilenceGainRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      recordingSilenceGainRef.current = null;
    }
    if (recordingSourceNodeRef.current) {
      try {
        recordingSourceNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      recordingSourceNodeRef.current = null;
    }
    if (recordingHighpassRef.current) {
      try {
        recordingHighpassRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      recordingHighpassRef.current = null;
    }
    if (recordingCompressorRef.current) {
      try {
        recordingCompressorRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      recordingCompressorRef.current = null;
    }
    if (recordingStreamRef.current) {
      recordingStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      recordingStreamRef.current = null;
    }
    if (recordingAudioCtxRef.current && recordingAudioCtxRef.current.state !== 'closed') {
      void recordingAudioCtxRef.current.close().catch(() => undefined);
      recordingAudioCtxRef.current = null;
    }
    recordingAnalyserRef.current = null;
    mediaRecorderRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      recordingDiscardRef.current = true;
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // Ignore unmount stop errors
      }
      cleanupRecordingResources();
    };
  }, [cleanupRecordingResources]);

  const dispatchRecordedAudio = useCallback(
    async (blob: Blob, durationSec: number, waveform: number[]) => {
      setSendingVoice(true);
      setSendError(null);
      try {
        const wavBlob =
          blob.type === 'audio/wav'
            ? blob
            : await convertAudioBlobToWav(blob, VOICE_WAV_SAMPLE_RATE);

        if (onSendVoiceMessage) {
          await onSendVoiceMessage({
            blob: wavBlob,
            durationSec,
            waveform,
            replyToId: replyingTo?.id,
          });
        } else {
          const dataUrl = await blobToDataUrl(wavBlob);
          const token = formatVoiceMessageToken({
            url: dataUrl,
            durationSec,
            mimeType: wavBlob.type || 'audio/wav',
            waveform,
          });
          await onSendMessage(token, replyingTo?.id);
        }
        setReplyingTo(null);
        onTypingActivity?.(false);
      } catch (err) {
        setSendError(
          err instanceof Error ? err.message : 'Unable to send voice message.'
        );
      } finally {
        setSendingVoice(false);
      }
    },
    [onSendMessage, onSendVoiceMessage, onTypingActivity, replyingTo?.id]
  );

  const finalizeRecording = useCallback(
    async (discard: boolean) => {
      if (recordingFinalizedRef.current) return;
      recordingFinalizedRef.current = true;

      const elapsedSec = Math.max(
        1,
        Math.min(
          MAX_VOICE_MESSAGE_SECONDS,
          Math.round((Date.now() - recordingStartTsRef.current) / 1000)
        )
      );
      const pcmChunks = [...recordingPcmChunksRef.current];
      const sourceSampleRate = recordingSampleRateRef.current;
      const mediaChunks = [...recordingChunksRef.current];
      const samples = [...recordingSamplesRef.current];
      const fallbackMime = recordingMimeRef.current || 'audio/webm';

      recordingPcmChunksRef.current = [];
      recordingChunksRef.current = [];
      cleanupRecordingResources();
      setIsRecording(false);
      setRecordingSeconds(0);

      if (discard) return;

      const waveform = sampleWaveformFromHistory(samples, 24);
      let wavBlob: Blob | null = null;

      if (pcmChunks.length > 0) {
        const encoded = encodePcmChunksToWav(
          pcmChunks,
          sourceSampleRate,
          VOICE_WAV_SAMPLE_RATE
        );
        if (encoded.size > 44) {
          wavBlob = encoded;
        }
      }

      if (!wavBlob && mediaChunks.length > 0) {
        const rawBlob = new Blob(mediaChunks, { type: fallbackMime });
        if (rawBlob.size > 0) {
          wavBlob = await convertAudioBlobToWav(rawBlob, VOICE_WAV_SAMPLE_RATE).catch(
            () => rawBlob
          );
        }
      }

      if (!wavBlob || wavBlob.size <= 44) {
        setSendError('No audio was captured. Check your microphone and try again.');
        return;
      }

      await dispatchRecordedAudio(wavBlob, elapsedSec, waveform);
    },
    [cleanupRecordingResources, dispatchRecordedAudio]
  );

  const stopRecordingVoice = useCallback(
    (discard: boolean) => {
      recordingDiscardRef.current = discard;
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
          return;
        } catch {
          // Fall through to direct finalization
        }
      }
      void finalizeRecording(discard);
    },
    [finalizeRecording]
  );

  const startRecordingVoice = useCallback(async () => {
    if (isRecording || sending || sendingVoice) return;
    setSendError(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setSendError('Voice message recording is not supported on this browser.');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
          sampleRate: 44100,
        },
      });
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        setSendError(
          'Microphone permission denied. Please allow mic access to record a voice message.'
        );
        return;
      }
    }

    recordingStreamRef.current = stream;
    recordingChunksRef.current = [];
    recordingPcmChunksRef.current = [];
    recordingSamplesRef.current = [];
    recordingDiscardRef.current = false;
    recordingFinalizedRef.current = false;
    recordingStartTsRef.current = Date.now();
    setRecordingSeconds(0);

    let audioCtxReady = false;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => undefined);
        }
        recordingSampleRateRef.current = ctx.sampleRate || 48000;
        const source = ctx.createMediaStreamSource(stream);

        // Vocal clarity chain: 85Hz high-pass filter (removes rumble) + gentle compressor
        const highpass = ctx.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.value = 85;
        highpass.Q.value = 0.707;

        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -24;
        compressor.knee.value = 18;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.25;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;

        const processor = ctx.createScriptProcessor(4096, 1, 1);
        const silenceGain = ctx.createGain();
        silenceGain.gain.value = 0;

        processor.onaudioprocess = (ev) => {
          if (recordingDiscardRef.current || recordingFinalizedRef.current) return;
          const channelData = ev.inputBuffer.getChannelData(0);
          if (channelData && channelData.length > 0) {
            recordingPcmChunksRef.current.push(new Float32Array(channelData));
          }
        };

        source.connect(highpass);
        highpass.connect(compressor);
        compressor.connect(analyser);
        compressor.connect(processor);
        processor.connect(silenceGain);
        silenceGain.connect(ctx.destination);

        recordingAudioCtxRef.current = ctx;
        recordingSourceNodeRef.current = source;
        recordingHighpassRef.current = highpass;
        recordingCompressorRef.current = compressor;
        recordingAnalyserRef.current = analyser;
        recordingProcessorRef.current = processor;
        recordingSilenceGainRef.current = silenceGain;
        audioCtxReady = true;
      }
    } catch {
      // Fall back to MediaRecorder if Web Audio capture cannot initialize
    }

    if (typeof MediaRecorder !== 'undefined') {
      const mimeType = pickSupportedAudioMimeType();
      try {
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
          : new MediaRecorder(stream);

        recordingMimeRef.current = recorder.mimeType || mimeType || 'audio/webm';
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            recordingChunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = () => {
          recordingMimeRef.current = recorder.mimeType || mimeType || 'audio/webm';
          void finalizeRecording(recordingDiscardRef.current);
        };

        recorder.start(250);
      } catch {
        mediaRecorderRef.current = null;
        if (!audioCtxReady) {
          cleanupRecordingResources();
          setSendError('Unable to initialize audio recorder on this device.');
          return;
        }
      }
    } else if (!audioCtxReady) {
      cleanupRecordingResources();
      setSendError('Voice message recording is not supported on this device.');
      return;
    }

    setIsRecording(true);

    const freqBuf = new Uint8Array(64);
    recordingTimerRef.current = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - recordingStartTsRef.current) / 1000);
      setRecordingSeconds(Math.min(MAX_VOICE_MESSAGE_SECONDS, elapsed));

      if (recordingAnalyserRef.current) {
        try {
          recordingAnalyserRef.current.getByteTimeDomainData(freqBuf);
          let peak = 0;
          for (let i = 0; i < freqBuf.length; i++) {
            const dev = Math.abs(freqBuf[i] - 128);
            if (dev > peak) peak = dev;
          }
          recordingSamplesRef.current.push(Math.min(100, Math.round((peak / 128) * 140)));
        } catch {
          // Ignore analyser errors
        }
      }

      if (elapsed >= MAX_VOICE_MESSAGE_SECONDS) {
        stopRecordingVoice(false);
      }
    }, 200);
  }, [
    cleanupRecordingResources,
    finalizeRecording,
    isRecording,
    sending,
    sendingVoice,
    stopRecordingVoice,
  ]);

  const insertMentionCandidate = useCallback(
    (candidate: MentionCandidate) => {
      if (!activeMentionMatch) return;
      const insertion = `@${candidate.handle} `;
      const before = input.slice(0, activeMentionMatch.startIdx);
      const after = input.slice(activeMentionMatch.endIdx);
      const nextValue = `${before}${insertion}${after}`;
      const nextPos = before.length + insertion.length;

      setInput(nextValue);
      setCursorPos(nextPos);
      onTypingActivity?.(nextValue.trim().length > 0);

      window.requestAnimationFrame(() => {
        if (textInputRef.current) {
          textInputRef.current.focus();
          textInputRef.current.setSelectionRange(nextPos, nextPos);
        }
      });
    },
    [activeMentionMatch, input, onTypingActivity]
  );

  const runTextOrSlashSubmission = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;

      const resolvedAuthorName =
        currentUserDisplayName ||
        usersById[currentUserId]?.displayName ||
        members?.find((m) => m.id === currentUserId)?.displayName ||
        'Member';

      if (trimmed.startsWith('/') && !trimmed.startsWith('//') && pendingFiles.length === 0) {
        if (/^\/wheel(?:\s|$)/i.test(trimmed)) {
          const wheelArgs = trimmed.replace(/^\/wheel\s*/i, '');
          const options = wheelArgs
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          if (options.length < 2) {
            throw new Error('Usage: /wheel Option 1, Option 2, Option 3');
          }
        }

        const result = executeBotSlashCommand({
          rawInput: trimmed,
          triggeredBy: resolvedAuthorName,
          members: mentionPool,
          serverName,
        });

        if (result.type === 'squad-ping') {
          if (onPingSquad) {
            await onPingSquad(result.note);
          } else {
            const helpResult = executeBotSlashCommand({
              rawInput: '/bothelp',
              triggeredBy: resolvedAuthorName,
              members: mentionPool,
              serverName,
            });
            await onSendMessage(
              helpResult.type === 'message' ? helpResult.content : trimmed,
              replyingTo?.id
            );
          }
        } else if (result.type === 'poll') {
          if (onCreateBotPoll) {
            await onCreateBotPoll({
              question: result.question,
              options: result.options,
              allowMultiple: result.allowMultiple,
            });
          } else if (onCreatePoll) {
            await onCreatePoll({
              question: result.question,
              options: result.options,
              allowMultiple: result.allowMultiple,
            });
          }
        } else if (result.type === 'message') {
          await onSendMessage(result.content, replyingTo?.id);
        }
      } else {
        await onSendMessage(
          trimmed,
          replyingTo?.id,
          pendingFiles.length > 0 ? pendingFiles : undefined
        );
      }

      setInput('');
      setCursorPos(0);
      setSlashDismissed(false);
      setReplyingTo(null);
      setPendingFiles([]);
      setEmojiMenuOpen(false);
      setStickerMenuOpen(false);
      onTypingActivity?.(false);
    },
    [
      currentUserDisplayName,
      currentUserId,
      members,
      mentionPool,
      onCreateBotPoll,
      onCreatePoll,
      onPingSquad,
      onSendMessage,
      onTypingActivity,
      pendingFiles,
      replyingTo?.id,
      serverName,
      usersById,
    ]
  );

  const selectSlashCommand = useCallback(
    (spec: BotSlashCommandSpec, submitIfAuto: boolean) => {
      if (submitIfAuto && spec.autoSubmit && !spec.requiresSquadPing) {
        setSendError(null);
        setSending(true);
        void runTextOrSlashSubmission(spec.insertText)
          .catch((err) => {
            setSendError(
              err instanceof Error ? err.message : 'Unable to execute bot command.'
            );
          })
          .finally(() => setSending(false));
        return;
      }

      const nextValue = spec.insertText;
      const nextPos = nextValue.length;
      setInput(nextValue);
      setCursorPos(nextPos);
      setSlashDismissed(true);
      onTypingActivity?.(true);

      window.requestAnimationFrame(() => {
        if (textInputRef.current) {
          textInputRef.current.focus();
          textInputRef.current.setSelectionRange(nextPos, nextPos);
        }
      });
    },
    [onTypingActivity, runTextOrSlashSubmission]
  );

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length > 0) {
      setPendingFiles((prev) => [...prev, ...selected].slice(0, 5));
    }
    e.target.value = '';
  };

  const handleInputChange = (val: string, nextCursor?: number) => {
    setInput(val);
    setSlashDismissed(false);
    if (typeof nextCursor === 'number') {
      setCursorPos(nextCursor);
    } else {
      setCursorPos(val.length);
    }
    onTypingActivity?.(val.trim().length > 0);
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionCandidates.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionIndex((prev) => (prev + 1) % mentionCandidates.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionIndex(
          (prev) => (prev - 1 + mentionCandidates.length) % mentionCandidates.length
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = mentionCandidates[mentionIndex] ?? mentionCandidates[0];
        if (chosen) {
          insertMentionCandidate(chosen);
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setCursorPos(0);
      }
      return;
    }

    if (slashCandidates.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((prev) => (prev + 1) % slashCandidates.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex(
          (prev) => (prev - 1 + slashCandidates.length) % slashCandidates.length
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = slashCandidates[slashIndex] ?? slashCandidates[0];
        if (chosen) {
          selectSlashCommand(chosen, e.key === 'Enter');
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashDismissed(true);
      }
      return;
    }

    if (e.key === 'Enter') {
      const wantsNewLine =
        e.shiftKey || matchesShortcut(e.nativeEvent, userPrefs.shortcuts.newLine);
      if (wantsNewLine) {
        if (!e.shiftKey) {
          e.preventDefault();
          const el = e.currentTarget;
          const start = el.selectionStart ?? input.length;
          const end = el.selectionEnd ?? start;
          const next = `${input.slice(0, start)}\n${input.slice(end)}`;
          handleInputChange(next, start + 1);
          window.requestAnimationFrame(() => {
            el.setSelectionRange(start + 1, start + 1);
          });
        }
        return;
      }
      e.preventDefault();
      const form = e.currentTarget.form;
      if (form) {
        form.requestSubmit();
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSendError(null);
    const trimmed = input.trim();
    if (!trimmed && pendingFiles.length === 0) return;

    setSending(true);
    try {
      await runTextOrSlashSubmission(
        trimmed || (pendingFiles.length > 0 ? 'Shared an attachment' : '')
      );
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleSendSticker = async (stickerId: string) => {
    setStickerMenuOpen(false);
    setEmojiMenuOpen(false);
    setSendError(null);
    setSending(true);
    try {
      await onSendMessage(formatStickerMessageToken(stickerId), replyingTo?.id);
      setReplyingTo(null);
      onTypingActivity?.(false);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Unable to send sticker.');
    } finally {
      setSending(false);
    }
  };

  const typingText =
    typingUsers.length === 1
      ? `${typingUsers[0]} is typing...`
      : typingUsers.length === 2
        ? `${typingUsers[0]} and ${typingUsers[1]} are typing...`
        : typingUsers.length > 2
          ? 'Several squad members are typing...'
          : null;

  const latestPin = pinnedMessages[0];

  return (
    <div className="flex min-h-0 w-full max-w-full min-w-0 flex-1 flex-col overflow-hidden bg-[#161324]">
      {/* Collapsible Pinned Announcement Banner */}
      {pinnedMessages.length > 0 && latestPin && (
        <div className="w-full max-w-full min-w-0 shrink-0 overflow-hidden border-b border-[#9D4EDD]/30 bg-[#1E1B2E] px-3 py-2 shadow-sm sm:px-5">
          <div className="flex w-full min-w-0 items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => jumpToMessageInStream(latestPin.id)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
              title="Jump to pinned message"
            >
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#9D4EDD]/25 text-[#e0aaff]">
                <Pin className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="shrink-0 rounded-full border border-[#9D4EDD]/60 bg-[#9D4EDD]/25 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#e0aaff]">
                    {pinnedMessages.length} Pinned
                  </span>
                  <span className="truncate text-[11px] font-semibold text-white">
                    {usersById[latestPin.authorId]?.displayName ?? 'Member'}
                  </span>
                </div>
                <p className="truncate text-[11px] text-zinc-300">
                  {getPinnedPreviewText(latestPin)}
                </p>
              </div>
            </button>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => jumpToMessageInStream(latestPin.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#9D4EDD]/45 bg-[#121218] px-2 py-1 text-[10px] font-semibold text-[#e0aaff] transition hover:border-[#9D4EDD] hover:text-white"
              >
                <span className="hidden sm:inline">Jump</span>
                <ArrowUpRight className="h-3 w-3" />
              </button>
              {effectiveCanPin && onTogglePin && (
                <button
                  type="button"
                  onClick={() => void onTogglePin(latestPin.id, false)}
                  title="Unpin message"
                  className="rounded-lg p-1 text-zinc-400 transition hover:bg-rose-500/20 hover:text-rose-300"
                >
                  <PinOff className="h-3.5 w-3.5" />
                </button>
              )}
              {pinnedMessages.length > 1 && (
                <button
                  type="button"
                  onClick={() => setPinsExpanded((v) => !v)}
                  title={pinsExpanded ? 'Collapse pinned list' : 'Show all pinned messages'}
                  className="rounded-lg p-1 text-zinc-300 transition hover:bg-white/10 hover:text-white"
                >
                  {pinsExpanded ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
              )}
            </div>
          </div>

          {pinsExpanded && pinnedMessages.length > 1 && (
            <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto border-t border-violet-500/15 pt-2">
              {pinnedMessages.slice(1).map((pin) => (
                <div
                  key={pin.id}
                  className="flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[#9D4EDD]/25 bg-[#121218] px-2.5 py-1.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPinsExpanded(false);
                      jumpToMessageInStream(pin.id);
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-[11px] font-semibold text-white">
                      {usersById[pin.authorId]?.displayName ?? 'Member'}
                      <span className="ml-1.5 font-normal text-zinc-400">
                        • {pin.createdAt}
                      </span>
                    </p>
                    <p className="truncate text-[11px] text-zinc-300">
                      {getPinnedPreviewText(pin)}
                    </p>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPinsExpanded(false);
                        jumpToMessageInStream(pin.id);
                      }}
                      className="rounded-md border border-[#9D4EDD]/40 bg-[#1E1B2E] px-2 py-0.5 text-[10px] font-semibold text-[#e0aaff] hover:text-white"
                    >
                      Jump
                    </button>
                    {effectiveCanPin && onTogglePin && (
                      <button
                        type="button"
                        onClick={() => void onTogglePin(pin.id, false)}
                        title="Unpin message"
                        className="rounded-md p-1 text-zinc-400 hover:bg-rose-500/20 hover:text-rose-300"
                      >
                        <PinOff className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Scrollable Message Stream */}
      <div className="w-full max-w-full min-w-0 flex-1 space-y-1 overflow-y-auto overflow-x-hidden px-3 py-4 sm:px-5">
        <div className="mb-6 rounded-2xl border border-violet-500/20 bg-gradient-to-br from-[#1d1730] to-[#13101d] p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-violet-400">
            Welcome to
          </p>
          <h3 className="mt-1 text-lg font-bold text-white">{channelLabel}</h3>
          <p className="mt-1 text-sm text-zinc-400">{welcomeSubtitle}</p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
            <span>Loading messages...</span>
          </div>
        ) : visibleMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <p className="text-sm font-medium text-zinc-300">
              {normalizedQuery
                ? 'No messages match your search.'
                : 'No messages yet — start the conversation!'}
            </p>
          </div>
        ) : (
          visibleMessages.map((msg) => {
            const baseAuthor = usersById[msg.authorId] ?? membersById[msg.authorId];
            const author: UserProfile = baseAuthor
              ? {
                  ...baseAuthor,
                  role: membersById[msg.authorId]?.role ?? baseAuthor.role,
                }
              : {
                  id: msg.authorId,
                  username: 'member',
                  displayName: 'Community Member',
                  tag: '#0000',
                  avatarColor: 'from-violet-600 to-purple-600',
                  avatarInitials: 'MC',
                  bannerColor: 'from-violet-700 to-purple-700',
                  status: 'offline',
                  bio: '',
                  joinedAt: '',
                };
            const replied = msg.replyToId ? messagesById[msg.replyToId] : undefined;
            const repliedAuthor = replied ? usersById[replied.authorId] : undefined;

            return (
              <MessageItem
                key={msg.id}
                message={msg}
                author={author}
                currentUserId={currentUserId}
                currentUser={currentUser}
                mentionUsers={mentionPool}
                repliedMessage={replied}
                repliedAuthor={repliedAuthor}
                pollsById={pollsById}
                isOwnMessage={msg.authorId === currentUserId}
                canDelete={canModerate}
                canPin={effectiveCanPin}
                isPinned={pinnedIdSet.has(msg.id)}
                isBookmarked={bookmarkedIdSet.has(msg.id)}
                isHighlighted={highlightedMsgId === msg.id}
                compactMode={compactMode}
                onReply={(m) => setReplyingTo(m)}
                onEdit={onEditMessage}
                onDelete={onDeleteMessage}
                onTogglePin={onTogglePin}
                onToggleBookmark={onToggleBookmark}
                onViewProfile={onViewProfile}
                onToggleReaction={onToggleReaction}
                onVotePoll={onVotePoll}
                onJoinVoiceChannel={onJoinVoiceChannel}
              />
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Typing indicator bar (fixed height to prevent layout jump) */}
      <div className="flex h-6 w-full max-w-full min-w-0 items-center gap-2 overflow-hidden px-3 text-xs text-zinc-400 sm:px-5">
        <div
          className={cn(
            'flex min-w-0 items-center gap-2 transition-opacity duration-200',
            typingText ? 'opacity-100' : 'opacity-90'
          )}
        >
          {typingText ? (
            <>
              <span className="inline-flex h-2 w-2 shrink-0 rounded-full bg-[#9D4EDD] shadow-[0_0_8px_#9D4EDD]" />
              <span className="flex shrink-0 items-center gap-1">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#9D4EDD] [animation-delay:-0.2s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#9D4EDD] [animation-delay:-0.1s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#9D4EDD]" />
              </span>
              <span className="truncate font-medium text-[#e0aaff]">{typingText}</span>
            </>
          ) : (
            <span className="truncate text-[11px] text-zinc-500">
              Type @ to mention • / for bot commands • Hover messages to reply or react
            </span>
          )}
        </div>
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="safe-area-bottom w-full max-w-full min-w-0 shrink-0 overflow-x-clip px-2.5 pt-1 md:px-4"
        style={{ paddingBottom: 'calc(0.85rem + env(safe-area-inset-bottom, 0px))' }}
      >
        {/* @Mentions Autocomplete Popup */}
        {mentionCandidates.length > 0 && !isRecording && (
          <div className="mb-2 max-h-60 overflow-y-auto rounded-2xl border border-[#9D4EDD]/45 bg-[#1E1B2E] p-1.5 shadow-2xl">
            <div className="flex items-center justify-between px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-purple-300/80">
              <span>Mention Member</span>
              <span>↑↓ Navigate • Enter/Tab Select</span>
            </div>
            {mentionCandidates.map((candidate, idx) => {
              const isSelected = idx === mentionIndex;
              return (
                <button
                  key={candidate.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertMentionCandidate(candidate);
                  }}
                  onMouseEnter={() => setMentionIndex(idx)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-xs transition',
                    isSelected
                      ? 'bg-[#9D4EDD]/30 text-white'
                      : 'text-zinc-200 hover:bg-[#121218]/70'
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {candidate.isEveryone ? (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#9D4EDD]/25 text-[#c77dff]">
                        <AtSign className="h-4 w-4" />
                      </div>
                    ) : candidate.user ? (
                      <UserAvatar user={candidate.user} size="xs" />
                    ) : null}
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">
                        {candidate.isEveryone ? '@everyone' : candidate.displayName}
                      </p>
                      <p className="truncate text-[11px] text-zinc-400">
                        {candidate.subtitle}
                      </p>
                    </div>
                  </div>
                  {isSelected && (
                    <span className="rounded bg-[#9D4EDD]/40 px-1.5 py-0.5 text-[10px] font-semibold text-purple-100">
                      Insert
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Slash Command Autocomplete Popup */}
        {mentionCandidates.length === 0 && slashCandidates.length > 0 && !isRecording && (
          <div className="mb-2 max-h-64 overflow-y-auto rounded-2xl border border-[#9D4EDD]/45 bg-[#1E1B2E] p-1.5 shadow-2xl">
            <div className="flex items-center justify-between px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-purple-300/80">
              <span className="inline-flex items-center gap-1.5">
                <Bot className="h-3 w-3 text-[#9D4EDD]" />
                Server Bot Commands
              </span>
              <span className="hidden sm:inline">↑↓ Navigate • Enter/Tab Select</span>
            </div>
            {slashCandidates.map((spec, idx) => {
              const isSelected = idx === slashIndex;
              return (
                <button
                  key={spec.command}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectSlashCommand(spec, true);
                  }}
                  onMouseEnter={() => setSlashIndex(idx)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition',
                    isSelected
                      ? 'bg-[#9D4EDD]/30 text-white'
                      : 'text-zinc-200 hover:bg-[#121218]/70'
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#9D4EDD]/20 text-[#e0aaff]">
                      {spec.requiresSquadPing ? (
                        <Flame className="h-3.5 w-3.5 text-amber-400" />
                      ) : (
                        <Terminal className="h-3.5 w-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-mono font-bold text-white">
                        {spec.usage}
                      </p>
                      <p className="truncate text-[11px] text-zinc-400">
                        {spec.description}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md border border-[#9D4EDD]/50 bg-[#121218] px-2 py-0.5 text-[10px] font-semibold text-[#c77dff]">
                    {spec.botName}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {sendError && (
          <div className="mb-2 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-200">
            <span>{sendError}</span>
            <button type="button" onClick={() => setSendError(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {replyingTo && (
          <div className="mb-2 flex items-center justify-between rounded-t-xl border border-b-0 border-violet-500/25 bg-[#1d182f] px-3.5 py-2 text-xs">
            <span className="truncate text-zinc-300">
              Replying to{' '}
              <strong className="text-violet-300">
                {usersById[replyingTo.authorId]?.displayName ?? 'User'}
              </strong>
              : <span className="text-zinc-400">{(replyingTo.content ?? '').slice(0, 60)}</span>
            </span>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              className="ml-2 text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {pendingFiles.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2 rounded-xl border border-violet-500/20 bg-[#1b162a] p-2.5">
            {pendingFiles.map((file, idx) => (
              <span
                key={`${file.name}-${idx}`}
                className="inline-flex items-center gap-2 rounded-lg bg-violet-500/15 px-2.5 py-1 text-xs text-violet-200"
              >
                <span className="max-w-[180px] truncate">{file.name}</span>
                <button
                  type="button"
                  onClick={() =>
                    setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="text-zinc-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />

        {isRecording ? (
          <div className="flex w-full min-w-0 items-center justify-between gap-2 rounded-2xl border border-[#9D4EDD]/60 bg-[#1E1B2E] px-3 py-2.5 shadow-[0_0_20px_rgba(157,78,221,0.28)] sm:gap-3 sm:px-3.5">
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
              <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" />
              <span className="shrink-0 font-mono text-sm font-bold text-white">
                {formatVoiceDuration(recordingSeconds)}
              </span>
              <span className="truncate text-xs text-zinc-300">
                Recording voice message (max 0:25)...
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => stopRecordingVoice(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-500/35 bg-[#121218] px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/15"
                title="Cancel recording"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Cancel
              </button>
              <button
                type="button"
                onClick={() => stopRecordingVoice(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#9D4EDD] px-3.5 py-1.5 text-xs font-bold text-white shadow-[0_0_14px_rgba(157,78,221,0.5)] transition hover:brightness-110"
                title="Send voice message"
              >
                <Send className="h-3.5 w-3.5" />
                Send
              </button>
            </div>
          </div>
        ) : (
          <div className="relative flex min-h-[56px] w-full max-w-full min-w-0 flex-wrap items-center gap-1.5 overflow-x-clip rounded-2xl border border-violet-500/25 bg-[#110e1b] p-2.5 shadow-inner focus-within:border-violet-400/60 md:min-h-[48px] md:flex-nowrap md:gap-2 md:p-2">
            {/* Left Tools (Row 2 left on mobile, Row 1 left on desktop) */}
            <div className="order-3 flex shrink-0 items-center gap-1 md:order-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Attach File or Image (max 10 MB)"
                className="flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg p-2 text-zinc-400 transition hover:bg-violet-500/15 hover:text-violet-200 md:min-h-0 md:min-w-0 md:p-1.5"
              >
                <Paperclip className="h-[21px] w-[21px] md:h-[18px] md:w-[18px]" />
              </button>

              {onCreatePoll && (
                <button
                  type="button"
                  onClick={() => {
                    setEmojiMenuOpen(false);
                    setStickerMenuOpen(false);
                    setPollModalOpen(true);
                    pushBackHistoryGuard('pollModal');
                  }}
                  title="Create a Poll"
                  className="flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg p-2 text-zinc-400 transition hover:bg-violet-500/15 hover:text-violet-200 md:min-h-0 md:min-w-0 md:p-1.5"
                >
                  <BarChart2 className="h-[21px] w-[21px] md:h-[18px] md:w-[18px]" />
                </button>
              )}

              {onPingSquad && (
                <button
                  type="button"
                  disabled={sending || squadCooldownSeconds > 0}
                  onClick={() => {
                    setSendError(null);
                    setSending(true);
                    void Promise.resolve(onPingSquad())
                      .catch((err) =>
                        setSendError(
                          err instanceof Error ? err.message : 'Unable to ping squad.'
                        )
                      )
                      .finally(() => setSending(false));
                  }}
                  title={
                    squadCooldownSeconds > 0
                      ? `Ping Squad cooldown (${squadCooldownSeconds}s)`
                      : 'Ping Squad (/squad)'
                  }
                  className="inline-flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center gap-1 rounded-lg border border-[#9D4EDD]/35 bg-[#1E1B2E] p-2 text-[11px] font-semibold text-purple-200 transition hover:border-[#9D4EDD] hover:bg-[#9D4EDD]/25 hover:text-white disabled:opacity-50 md:min-h-0 md:min-w-0 md:px-2 md:py-1"
                >
                  <Flame className="h-[21px] w-[21px] text-amber-400 md:h-[18px] md:w-[18px]" />
                  <span className="hidden md:inline">
                    {squadCooldownSeconds > 0 ? `${squadCooldownSeconds}s` : '/squad'}
                  </span>
                </button>
              )}
            </div>

            {/* Text Input (Row 1 left on mobile, Row 1 center on desktop) */}
            <textarea
              ref={textInputRef}
              rows={1}
              value={input}
              onChange={(e) =>
                handleInputChange(e.target.value, e.target.selectionStart ?? e.target.value.length)
              }
              onClick={(e) => setCursorPos(e.currentTarget.selectionStart ?? input.length)}
              onKeyUp={(e) => {
                if (!['ArrowUp', 'ArrowDown', 'Enter', 'Tab', 'Escape'].includes(e.key)) {
                  setCursorPos(e.currentTarget.selectionStart ?? input.length);
                }
              }}
              onKeyDown={handleInputKeyDown}
              placeholder={`${uiStrings.messagePlaceholderPrefix} ${channelLabel}`}
              className="order-1 max-h-28 min-w-0 flex-1 basis-[calc(100%-3rem)] resize-none overflow-y-auto bg-transparent px-1 py-1 text-[15px] leading-snug text-zinc-100 placeholder:text-zinc-500 focus:outline-none md:order-2 md:basis-auto md:px-0 md:text-[14px]"
            />

            {/* Right Tools (Row 2 right on mobile, Row 1 right on desktop) */}
            <div className="relative order-4 ml-auto flex shrink-0 items-center gap-1 md:order-3 md:ml-0">
              <button
                type="button"
                disabled={sending || sendingVoice}
                onClick={() => void startRecordingVoice()}
                title="Record Voice Message (up to 25s)"
                className="flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg p-2 text-zinc-400 transition hover:bg-[#9D4EDD]/20 hover:text-[#e0aaff] disabled:opacity-50 md:min-h-0 md:min-w-0 md:p-1.5"
              >
                {sendingVoice ? (
                  <Loader2 className="h-[21px] w-[21px] animate-spin text-[#9D4EDD] md:h-[18px] md:w-[18px]" />
                ) : (
                  <Mic className="h-[21px] w-[21px] md:h-[18px] md:w-[18px]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setEmojiMenuOpen(false);
                  setStickerMenuOpen((v) => {
                    const next = !v;
                    if (next) pushBackHistoryGuard('stickerPicker');
                    return next;
                  });
                }}
                title="Send Sticker"
                className={
                  stickerMenuOpen
                    ? 'flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg bg-violet-500/20 p-2 text-violet-200 transition md:min-h-0 md:min-w-0 md:p-1.5'
                    : 'flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg p-2 text-zinc-400 transition hover:bg-violet-500/15 hover:text-violet-200 md:min-h-0 md:min-w-0 md:p-1.5'
                }
              >
                <Sticker className="h-[21px] w-[21px] md:h-[18px] md:w-[18px]" />
              </button>

              <StickerPicker
                open={stickerMenuOpen}
                onSelectSticker={(id) => void handleSendSticker(id)}
              />

              <button
                type="button"
                onClick={() => {
                  setStickerMenuOpen(false);
                  setEmojiMenuOpen((v) => {
                    const next = !v;
                    if (next) pushBackHistoryGuard('emojiPicker');
                    return next;
                  });
                }}
                title="Insert Emoji"
                className="flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg p-2 text-zinc-400 transition hover:bg-violet-500/15 hover:text-violet-200 md:min-h-0 md:min-w-0 md:p-1.5"
              >
                <Smile className="h-[21px] w-[21px] md:h-[18px] md:w-[18px]" />
              </button>

              {emojiMenuOpen && (
                <div className="absolute bottom-12 right-0 z-20 flex gap-1 rounded-xl border border-violet-500/25 bg-[#191528] p-1.5 shadow-xl">
                  {QUICK_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        handleInputChange(`${input}${emoji}`, input.length + emoji.length);
                        setEmojiMenuOpen(false);
                      }}
                      className="rounded-lg p-1 text-base hover:bg-violet-500/20"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Send Button (Row 1 right on mobile, Row 1 far-right on desktop) */}
            <button
              type="submit"
              disabled={sending || sendingVoice}
              className="order-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md shadow-violet-700/30 transition hover:brightness-110 disabled:opacity-60 md:order-4 md:h-8 md:w-8"
              title="Send Message"
            >
              {sending ? (
                <Loader2 className="h-[18px] w-[18px] animate-spin md:h-4 md:w-4" />
              ) : (
                <Send className="h-[18px] w-[18px] md:h-4 md:w-4" />
              )}
            </button>
          </div>
        )}
      </form>

      {onCreatePoll && (
        <CreatePollModal
          open={pollModalOpen}
          onClose={() => setPollModalOpen(false)}
          onCreatePoll={onCreatePoll}
        />
      )}
    </div>
  );
}
