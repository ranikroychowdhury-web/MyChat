import { Phone, PhoneOff, Video } from 'lucide-react';

export interface IncomingCallInvite {
  callId: string;
  threadId: string;
  fromUserId: string;
  fromName: string;
  withVideo: boolean;
}

interface IncomingCallBannerProps {
  invite: IncomingCallInvite | null;
  onAccept: (withVideo: boolean) => void;
  onDecline: () => void;
}

export function IncomingCallBanner({
  invite,
  onAccept,
  onDecline,
}: IncomingCallBannerProps) {
  if (!invite) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 w-80 rounded-2xl border border-violet-400/40 bg-[#171326]/95 p-4 shadow-2xl shadow-violet-950/60 backdrop-blur-xl">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white voice-speaking">
          {invite.withVideo ? <Video className="h-5 w-5" /> : <Phone className="h-5 w-5" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-white">{invite.fromName}</p>
          <p className="text-xs text-violet-300">
            Incoming {invite.withVideo ? 'video' : 'audio'} call...
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onAccept(false)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
        >
          <Phone className="h-3.5 w-3.5" /> Audio
        </button>
        <button
          type="button"
          onClick={() => onAccept(true)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-violet-600 py-2 text-xs font-semibold text-white transition hover:bg-violet-500"
        >
          <Video className="h-3.5 w-3.5" /> Video
        </button>
        <button
          type="button"
          onClick={onDecline}
          className="flex items-center justify-center rounded-xl bg-rose-600/90 px-3 py-2 text-xs font-semibold text-white transition hover:bg-rose-500"
          title="Decline"
        >
          <PhoneOff className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
