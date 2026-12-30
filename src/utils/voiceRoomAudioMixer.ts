export interface UserMixPreference {
  volume: number; // 0..200
  muted: boolean;
}

const VOLUME_KEY_PREFIX = 'mychat_vol_';

export function readStoredUserMix(userId: string): UserMixPreference {
  if (typeof window === 'undefined' || !userId) {
    return { volume: 100, muted: false };
  }
  try {
    const raw = window.localStorage.getItem(`${VOLUME_KEY_PREFIX}${userId}`);
    if (!raw) return { volume: 100, muted: false };
    if (raw.startsWith('{')) {
      const parsed = JSON.parse(raw) as Partial<UserMixPreference>;
      const vol =
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(200, Math.round(parsed.volume)))
          : 100;
      return { volume: vol, muted: Boolean(parsed.muted) };
    }
    const num = Number(raw);
    if (Number.isFinite(num)) {
      const vol = Math.max(0, Math.min(200, Math.round(num)));
      return { volume: vol, muted: vol === 0 };
    }
  } catch {
    // Ignore storage read errors
  }
  return { volume: 100, muted: false };
}

export function writeStoredUserMix(userId: string, mix: UserMixPreference): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(
      `${VOLUME_KEY_PREFIX}${userId}`,
      JSON.stringify({
        volume: Math.max(0, Math.min(200, Math.round(mix.volume))),
        muted: Boolean(mix.muted),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

interface AttachedUserAudio {
  streamId: string;
  el: HTMLMediaElement;
  source: MediaStreamAudioSourceNode;
  gain: GainNode;
}

/**
 * Per-participant Web Audio mixer that routes remote media streams through
 * GainNode (0.0 -> 2.0 boost) + DynamicsCompressorNode to prevent clipping.
 */
export class VoiceRoomAudioMixer {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterDeafenGain: GainNode | null = null;
  private attachedByEl = new WeakMap<HTMLMediaElement, string>();
  private channelsByUser = new Map<string, AttachedUserAudio>();
  private mixByUser = new Map<string, UserMixPreference>();
  private deafened = false;

  private ensureContext(): boolean {
    if (typeof window === 'undefined') return false;
    if (this.ctx && this.ctx.state !== 'closed') {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      return true;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      const ctx = new AudioCtx();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -8;
      compressor.knee.value = 12;
      compressor.ratio.value = 10;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.16;

      const master = ctx.createGain();
      master.gain.value = this.deafened ? 0 : 1;

      compressor.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.compressor = compressor;
      this.masterDeafenGain = master;
      return true;
    } catch {
      return false;
    }
  }

  public setDeafened(nextDeafened: boolean): void {
    this.deafened = nextDeafened;
    if (this.masterDeafenGain && this.ctx) {
      try {
        this.masterDeafenGain.gain.setTargetAtTime(
          nextDeafened ? 0 : 1,
          this.ctx.currentTime,
          0.015
        );
      } catch {
        this.masterDeafenGain.gain.value = nextDeafened ? 0 : 1;
      }
    }
    this.channelsByUser.forEach((ch, uid) => {
      this.applyGainForUser(uid, ch);
    });
  }

  public setUserMix(userId: string, mix: UserMixPreference): void {
    this.mixByUser.set(userId, mix);
    writeStoredUserMix(userId, mix);
    const ch = this.channelsByUser.get(userId);
    if (ch) {
      this.applyGainForUser(userId, ch);
    }
  }

  public getUserMix(userId: string): UserMixPreference {
    const cached = this.mixByUser.get(userId);
    if (cached) return cached;
    const loaded = readStoredUserMix(userId);
    this.mixByUser.set(userId, loaded);
    return loaded;
  }

  public attachRemoteMediaElement(el: HTMLMediaElement, userId: string): void {
    if (!userId || !el) return;
    const srcObj = el.srcObject;
    if (!(srcObj instanceof MediaStream)) return;
    if (srcObj.getAudioTracks().length === 0) return;

    const alreadyUser = this.attachedByEl.get(el);
    const existing = this.channelsByUser.get(userId);
    if (alreadyUser === userId && existing && existing.streamId === srcObj.id) {
      this.applyGainForUser(userId, existing);
      return;
    }

    if (!this.ensureContext() || !this.ctx || !this.compressor) {
      // Fallback: apply clamped HTMLMediaElement volume when Web Audio isn't available
      const mix = this.getUserMix(userId);
      el.muted = this.deafened || mix.muted || mix.volume === 0;
      el.volume = Math.min(1, Math.max(0, mix.volume / 100));
      return;
    }

    try {
      if (existing) {
        try {
          existing.source.disconnect();
          existing.gain.disconnect();
        } catch {
          // Ignore old graph disconnect
        }
      }

      const source = this.ctx.createMediaStreamSource(srcObj);
      const gain = this.ctx.createGain();
      source.connect(gain);
      gain.connect(this.compressor);

      // Mute raw HTML element playback so audio only plays once through our GainNode mix
      el.muted = true;
      el.volume = 0;

      const entry: AttachedUserAudio = {
        streamId: srcObj.id,
        el,
        source,
        gain,
      };
      this.attachedByEl.set(el, userId);
      this.channelsByUser.set(userId, entry);
      this.applyGainForUser(userId, entry);
    } catch {
      const mix = this.getUserMix(userId);
      el.muted = this.deafened || mix.muted || mix.volume === 0;
      el.volume = Math.min(1, Math.max(0, mix.volume / 100));
    }
  }

  public async setOutputSinkId(sinkId: string): Promise<void> {
    if (!sinkId) return;
    const ctxWithSink = this.ctx as
      | (AudioContext & { setSinkId?: (id: string) => Promise<void> })
      | null;
    if (ctxWithSink && typeof ctxWithSink.setSinkId === 'function') {
      try {
        await ctxWithSink.setSinkId(sinkId);
      } catch {
        // Ignore unsupported WebView AudioContext.setSinkId
      }
    }
  }

  private applyGainForUser(userId: string, entry: AttachedUserAudio): void {
    const mix = this.getUserMix(userId);
    const targetGain =
      this.deafened || mix.muted ? 0 : Math.max(0, Math.min(2, mix.volume / 100));

    if (this.ctx) {
      try {
        entry.gain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.015);
      } catch {
        entry.gain.gain.value = targetGain;
      }
    } else {
      entry.gain.gain.value = targetGain;
    }
  }

  public dispose(): void {
    this.channelsByUser.forEach((ch) => {
      try {
        ch.source.disconnect();
        ch.gain.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    });
    this.channelsByUser.clear();
    this.attachedByEl = new WeakMap();
    if (this.ctx && this.ctx.state !== 'closed') {
      const toClose = this.ctx;
      this.ctx = null;
      void toClose.close().catch(() => undefined);
    }
    this.compressor = null;
    this.masterDeafenGain = null;
  }
}
