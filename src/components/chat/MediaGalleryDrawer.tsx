import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Layers,
  Mic,
  X,
} from 'lucide-react';
import type { ChatMessage, UserProfile } from '../../types';
import { parseVoiceMessageToken, type VoiceMessagePayload } from '../../utils/voiceMessage';
import { VoiceMessageCard } from './VoiceMessageCard';
import { cn } from '../../lib/cn';

type GalleryTab = 'all' | 'images' | 'voice-files';

interface GalleryImageItem {
  kind: 'image';
  id: string;
  messageId: string;
  name: string;
  size: string;
  url?: string;
  previewGradient?: string;
  authorName: string;
  createdAt: string;
}

interface GalleryFileItem {
  kind: 'file';
  id: string;
  messageId: string;
  name: string;
  size: string;
  url?: string;
  authorName: string;
  createdAt: string;
}

interface GalleryVoiceItem {
  kind: 'voice';
  id: string;
  messageId: string;
  payload: VoiceMessagePayload;
  fallbackAudioUrl?: string;
  storagePath?: string;
  authorName: string;
  createdAt: string;
}

interface MediaGalleryDrawerProps {
  open: boolean;
  channelLabel: string;
  messages: ChatMessage[];
  usersById: Record<string, UserProfile>;
  lightboxOpen?: boolean;
  onLightboxChange?: (open: boolean) => void;
  onClose: () => void;
  onJumpToMessage: (messageId: string) => void;
}

export function MediaGalleryDrawer({
  open,
  channelLabel,
  messages,
  usersById,
  lightboxOpen,
  onLightboxChange,
  onClose,
  onJumpToMessage,
}: MediaGalleryDrawerProps) {
  const [tab, setTab] = useState<GalleryTab>('all');
  const [lightboxItem, setLightboxItem] = useState<GalleryImageItem | null>(null);

  useEffect(() => {
    if (lightboxOpen === false) {
      setLightboxItem(null);
    }
  }, [lightboxOpen]);

  const updateLightboxItem = (item: GalleryImageItem | null) => {
    setLightboxItem(item);
    onLightboxChange?.(Boolean(item));
  };

  const { images, voiceAndFiles } = useMemo(() => {
    const imgList: GalleryImageItem[] = [];
    const vfList: Array<GalleryFileItem | GalleryVoiceItem> = [];

    const ordered = [...messages].reverse();
    for (const msg of ordered) {
      const authorName = usersById[msg.authorId]?.displayName ?? 'Member';
      const voice = parseVoiceMessageToken(msg.content);
      if (voice) {
        vfList.push({
          kind: 'voice',
          id: `voice-${msg.id}`,
          messageId: msg.id,
          payload: voice,
          fallbackAudioUrl: msg.attachments?.[0]?.url,
          storagePath: voice.storagePath || msg.attachments?.[0]?.path,
          authorName,
          createdAt: msg.createdAt,
        });
        continue;
      }

      for (const att of msg.attachments ?? []) {
        if (att.type === 'image' || att.mimeType?.startsWith('image/')) {
          imgList.push({
            kind: 'image',
            id: `${msg.id}-${att.id}`,
            messageId: msg.id,
            name: att.name,
            size: att.size,
            url: att.url,
            previewGradient: att.previewGradient,
            authorName,
            createdAt: msg.createdAt,
          });
        } else {
          vfList.push({
            kind: 'file',
            id: `${msg.id}-${att.id}`,
            messageId: msg.id,
            name: att.name,
            size: att.size,
            url: att.url,
            authorName,
            createdAt: msg.createdAt,
          });
        }
      }
    }

    return { images: imgList, voiceAndFiles: vfList };
  }, [messages, usersById]);

  if (!open) return null;

  const totalCount = images.length + voiceAndFiles.length;
  const showImages = tab === 'all' || tab === 'images';
  const showVoiceFiles = tab === 'all' || tab === 'voice-files';

  const handleJump = (messageId: string) => {
    updateLightboxItem(null);
    onClose();
    onJumpToMessage(messageId);
  };

  return (
    <>
      <div className="fixed inset-0 z-40 flex justify-end">
        <div
          className="flex-1 bg-black/65 backdrop-blur-xs"
          onClick={onClose}
        />
        <aside className="flex h-full w-full max-w-full flex-col border-l border-[#9D4EDD]/30 bg-[#1E1B2E] shadow-2xl sm:w-[460px] md:w-[520px]">
          {/* Drawer Header */}
          <div
            className="flex shrink-0 items-center justify-between gap-3 border-b border-[#9D4EDD]/25 bg-[#121218] px-4 py-3.5"
            style={{ paddingTop: 'calc(0.875rem + env(safe-area-inset-top, 0px))' }}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#9D4EDD]/25 text-[#e0aaff]">
                <Layers className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-white">
                  Media &amp; Clips Gallery
                </h3>
                <p className="truncate text-[11px] text-zinc-400">
                  {channelLabel} • {totalCount} {totalCount === 1 ? 'item' : 'items'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Media Gallery"
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Filter Tabs */}
          <div className="flex shrink-0 gap-1.5 border-b border-violet-500/15 bg-[#161324] px-3 py-2.5">
            {(
              [
                ['all', `All Media (${totalCount})`],
                ['images', `Screenshots & Images (${images.length})`],
                ['voice-files', `Voice & Files (${voiceAndFiles.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={cn(
                  'min-w-0 flex-1 truncate rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition',
                  tab === key
                    ? 'bg-[#9D4EDD] text-white shadow-[0_0_12px_rgba(157,78,221,0.45)]'
                    : 'bg-[#121218] text-zinc-400 hover:text-white'
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Drawer Content */}
          <div className="flex-1 space-y-5 overflow-y-auto p-3.5 sm:p-4">
            {totalCount === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#9D4EDD]/30 bg-[#121218] px-5 py-14 text-center">
                <ImageIcon className="mb-3 h-9 w-9 text-[#9D4EDD]/75" />
                <p className="text-sm font-semibold text-white">No shared media yet</p>
                <p className="mt-1 max-w-xs text-xs text-zinc-400">
                  Screenshots, images, voice notes, and files posted in {channelLabel} will appear here automatically.
                </p>
              </div>
            ) : (
              <>
                {showImages && images.length > 0 && (
                  <div>
                    <p className="mb-2.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#c77dff]">
                      <ImageIcon className="h-3.5 w-3.5" />
                      Screenshots &amp; Images ({images.length})
                    </p>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {images.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => updateLightboxItem(item)}
                          className="group relative flex flex-col overflow-hidden rounded-xl border border-[#9D4EDD]/25 bg-[#121218] text-left transition hover:border-[#9D4EDD]"
                        >
                          <div className="aspect-square w-full overflow-hidden bg-[#0b0a10]">
                            {item.url ? (
                              <img
                                src={item.url}
                                alt={item.name}
                                loading="lazy"
                                className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                              />
                            ) : (
                              <div
                                className={cn(
                                  'flex h-full w-full items-center justify-center bg-gradient-to-br',
                                  item.previewGradient || 'from-violet-600/30 to-purple-800/30'
                                )}
                              >
                                <ImageIcon className="h-6 w-6 text-violet-200/80" />
                              </div>
                            )}
                          </div>
                          <div className="px-2 py-1.5">
                            <p className="truncate text-[11px] font-semibold text-white">
                              {item.authorName}
                            </p>
                            <p className="truncate text-[10px] text-zinc-400">
                              {item.createdAt}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {showVoiceFiles && voiceAndFiles.length > 0 && (
                  <div>
                    <p className="mb-2.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#c77dff]">
                      <Mic className="h-3.5 w-3.5" />
                      Voice Notes &amp; Files ({voiceAndFiles.length})
                    </p>
                    <div className="space-y-2.5">
                      {voiceAndFiles.map((item) =>
                        item.kind === 'voice' ? (
                          <div
                            key={item.id}
                            className="rounded-2xl border border-[#9D4EDD]/25 bg-[#121218] p-3"
                          >
                            <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                              <span className="truncate font-semibold text-white">
                                {item.authorName}{' '}
                                <span className="font-normal text-zinc-400">
                                  • {item.createdAt}
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleJump(item.messageId)}
                                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#9D4EDD]/40 bg-[#1E1B2E] px-2 py-0.5 text-[10px] font-semibold text-[#e0aaff] hover:border-[#9D4EDD] hover:text-white"
                              >
                                Jump
                                <ArrowUpRight className="h-3 w-3" />
                              </button>
                            </div>
                            <VoiceMessageCard
                              payload={item.payload}
                              fallbackAudioUrl={item.fallbackAudioUrl}
                              storagePath={item.storagePath}
                            />
                          </div>
                        ) : (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-[#9D4EDD]/25 bg-[#121218] px-3 py-2.5"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#9D4EDD]/20 text-[#e0aaff]">
                                <FileText className="h-4 w-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-white">
                                  {item.name}
                                </p>
                                <p className="truncate text-[10px] text-zinc-400">
                                  {item.authorName} • {item.createdAt} • {item.size}
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleJump(item.messageId)}
                                className="rounded-lg border border-[#9D4EDD]/40 bg-[#1E1B2E] px-2 py-1 text-[10px] font-semibold text-[#e0aaff] hover:border-[#9D4EDD] hover:text-white"
                              >
                                Jump
                              </button>
                              {item.url && (
                                <a
                                  href={item.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  download={item.name}
                                  className="rounded-lg bg-[#9D4EDD]/25 p-1.5 text-[#e0aaff] hover:bg-[#9D4EDD] hover:text-white"
                                  title="Download file"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )}

                {((tab === 'images' && images.length === 0) ||
                  (tab === 'voice-files' && voiceAndFiles.length === 0)) && (
                  <div className="rounded-2xl border border-violet-500/20 bg-[#121218] px-4 py-10 text-center text-xs text-zinc-400">
                    Nothing in this category yet.
                  </div>
                )}
              </>
            )}
          </div>
        </aside>
      </div>

      {/* Full-Resolution Lightbox Viewer */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          onClick={() => updateLightboxItem(null)}
        >
          <div
            className="flex w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#9D4EDD]/40 bg-[#121218] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-violet-500/20 bg-[#1E1B2E] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">{lightboxItem.name}</p>
                <p className="truncate text-[11px] text-zinc-400">
                  Shared by {lightboxItem.authorName} • {lightboxItem.createdAt} •{' '}
                  {lightboxItem.size}
                </p>
              </div>
              <button
                type="button"
                onClick={() => updateLightboxItem(null)}
                aria-label="Close lightbox"
                className="rounded-lg p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex max-h-[68vh] items-center justify-center bg-[#09080d] p-2 sm:p-4">
              {lightboxItem.url ? (
                <img
                  src={lightboxItem.url}
                  alt={lightboxItem.name}
                  className="max-h-[62vh] max-w-full rounded-lg object-contain"
                />
              ) : (
                <div className="flex h-64 w-full items-center justify-center text-zinc-400">
                  Preview unavailable
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-violet-500/20 bg-[#1E1B2E] px-4 py-3">
              <button
                type="button"
                onClick={() => handleJump(lightboxItem.messageId)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#9D4EDD]/50 bg-[#121218] px-3.5 py-2 text-xs font-semibold text-[#e0aaff] transition hover:border-[#9D4EDD] hover:text-white"
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                Jump to Message
              </button>

              {lightboxItem.url && (
                <div className="flex items-center gap-2">
                  <a
                    href={lightboxItem.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/30 bg-[#121218] px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Original
                  </a>
                  <a
                    href={lightboxItem.url}
                    download={lightboxItem.name}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#9D4EDD] px-3.5 py-2 text-xs font-bold text-white shadow-[0_0_14px_rgba(157,78,221,0.45)] transition hover:brightness-110"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
