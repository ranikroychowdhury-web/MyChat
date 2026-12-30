export type SoundboardSoundId =
  | 'airhorn'
  | 'gg'
  | 'bruh'
  | 'headshot'
  | 'drumroll'
  | 'cheer';

export interface SoundboardItem {
  id: SoundboardSoundId;
  label: string;
  subtitle: string;
  emoji: string;
  accentHex: string;
  buttonClass: string;
}

export const SOUNDBOARD_COOLDOWN_MS = 3000;

export const SOUNDBOARD_ITEMS: SoundboardItem[] = [
  {
    id: 'airhorn',
    label: 'Airhorn',
    subtitle: 'Hype burst',
    emoji: '🔥',
    accentHex: '#F59E0B',
    buttonClass:
      'border-[#F59E0B]/45 bg-[#F59E0B]/12 text-amber-200 hover:border-[#F59E0B] hover:bg-[#F59E0B]/22',
  },
  {
    id: 'gg',
    label: 'GG / Victory',
    subtitle: 'Win chime',
    emoji: '🏆',
    accentHex: '#10B981',
    buttonClass:
      'border-[#10B981]/45 bg-[#10B981]/12 text-emerald-200 hover:border-[#10B981] hover:bg-[#10B981]/22',
  },
  {
    id: 'bruh',
    label: 'Bruh / Fail',
    subtitle: 'Synth drop',
    emoji: '💀',
    accentHex: '#EF4444',
    buttonClass:
      'border-[#EF4444]/45 bg-[#EF4444]/12 text-rose-200 hover:border-[#EF4444] hover:bg-[#EF4444]/22',
  },
  {
    id: 'headshot',
    label: 'Headshot',
    subtitle: 'Hit ding',
    emoji: '🎯',
    accentHex: '#06B6D4',
    buttonClass:
      'border-[#06B6D4]/45 bg-[#06B6D4]/12 text-cyan-200 hover:border-[#06B6D4] hover:bg-[#06B6D4]/22',
  },
  {
    id: 'drumroll',
    label: 'Drumroll',
    subtitle: 'Build-up',
    emoji: '🥁',
    accentHex: '#9D4EDD',
    buttonClass:
      'border-[#9D4EDD]/50 bg-[#9D4EDD]/15 text-purple-200 hover:border-[#9D4EDD] hover:bg-[#9D4EDD]/28',
  },
  {
    id: 'cheer',
    label: 'Laugh / Cheer',
    subtitle: 'Chord pop',
    emoji: '🎉',
    accentHex: '#EC4899',
    buttonClass:
      'border-[#EC4899]/45 bg-[#EC4899]/12 text-pink-200 hover:border-[#EC4899] hover:bg-[#EC4899]/22',
  },
];

export function getSoundboardItem(id: string): SoundboardItem | undefined {
  return SOUNDBOARD_ITEMS.find((item) => item.id === id);
}

let sbAudioCtx: AudioContext | null = null;

function getSoundboardAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sbAudioCtx || sbAudioCtx.state === 'closed') {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      sbAudioCtx = new Ctx();
    }
  }
  return sbAudioCtx;
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

export function playSoundboardEffect(soundId: SoundboardSoundId): void {
  try {
    const ctx = getSoundboardAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.32, now);
    master.connect(ctx.destination);

    if (soundId === 'airhorn') {
      // Triple hype blast: two short stabs + one sustained chord horn
      const bursts = [
        { offset: 0, dur: 0.12 },
        { offset: 0.16, dur: 0.12 },
        { offset: 0.32, dur: 0.44 },
      ];
      const freqs = [392, 493.88, 587.33];
      for (const burst of bursts) {
        const start = now + burst.offset;
        const end = start + burst.dur;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1150, start);
        filter.Q.setValueAtTime(1.4, start);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, start);
        g.gain.exponentialRampToValueAtTime(0.28, start + 0.015);
        g.gain.setValueAtTime(0.25, Math.max(start + 0.02, end - 0.04));
        g.gain.exponentialRampToValueAtTime(0.001, end);

        filter.connect(g);
        g.connect(master);

        for (const f of freqs) {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f, start);
          osc.frequency.linearRampToValueAtTime(f * 0.985, end);
          osc.connect(filter);
          osc.start(start);
          osc.stop(end + 0.01);
        }
      }
      return;
    }

    if (soundId === 'gg') {
      // Bright victory arpeggio (C5 -> E5 -> G5 -> C6)
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.085;
        const dur = idx === notes.length - 1 ? 0.45 : 0.18;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        overtone.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        overtone.frequency.setValueAtTime(freq * 2, start);

        g.gain.setValueAtTime(0.001, start);
        g.gain.exponentialRampToValueAtTime(0.24, start + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, start + dur);

        osc.connect(g);
        overtone.connect(g);
        g.connect(master);
        osc.start(start);
        overtone.start(start);
        osc.stop(start + dur + 0.01);
        overtone.stop(start + dur + 0.01);
      });
      return;
    }

    if (soundId === 'bruh') {
      // Descending bass drop + wah wobble
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'sawtooth';
      sub.type = 'sine';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(64, now + 0.55);
      sub.frequency.setValueAtTime(105, now);
      sub.frequency.exponentialRampToValueAtTime(42, now + 0.55);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(190, now + 0.55);

      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.36, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(g);
      g.connect(master);
      osc.start(now);
      sub.start(now);
      osc.stop(now + 0.64);
      sub.stop(now + 0.64);
      return;
    }

    if (soundId === 'headshot') {
      // Sharp hitmarker click + crystalline high ding
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 0.045);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400, now);
      const clickGain = ctx.createGain();
      clickGain.gain.setValueAtTime(0.45, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      noise.connect(hp);
      hp.connect(clickGain);
      clickGain.connect(master);
      noise.start(now);

      const ping = ctx.createOscillator();
      const ping2 = ctx.createOscillator();
      const pg = ctx.createGain();
      ping.type = 'sine';
      ping2.type = 'sine';
      ping.frequency.setValueAtTime(2093, now + 0.015);
      ping2.frequency.setValueAtTime(3136, now + 0.015);
      pg.gain.setValueAtTime(0.001, now + 0.015);
      pg.gain.exponentialRampToValueAtTime(0.34, now + 0.025);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      ping.connect(pg);
      ping2.connect(pg);
      pg.connect(master);
      ping.start(now + 0.015);
      ping2.start(now + 0.015);
      ping.stop(now + 0.44);
      ping2.stop(now + 0.44);
      return;
    }

    if (soundId === 'drumroll') {
      // 9 rapid snare taps + bright crash finish
      const hits = 9;
      for (let i = 0; i < hits; i++) {
        const start = now + i * 0.068;
        const src = ctx.createBufferSource();
        src.buffer = createNoiseBuffer(ctx, 0.055);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(950 + i * 95, start);
        bp.Q.setValueAtTime(1.8, start);
        const hg = ctx.createGain();
        hg.gain.setValueAtTime(0.12 + i * 0.02, start);
        hg.gain.exponentialRampToValueAtTime(0.001, start + 0.052);
        src.connect(bp);
        bp.connect(hg);
        hg.connect(master);
        src.start(start);
      }

      const finStart = now + hits * 0.068 + 0.03;
      const finOsc = ctx.createOscillator();
      const finNoise = ctx.createBufferSource();
      finNoise.buffer = createNoiseBuffer(ctx, 0.35);
      const fg = ctx.createGain();
      finOsc.type = 'triangle';
      finOsc.frequency.setValueAtTime(160, finStart);
      finOsc.frequency.exponentialRampToValueAtTime(55, finStart + 0.22);
      fg.gain.setValueAtTime(0.32, finStart);
      fg.gain.exponentialRampToValueAtTime(0.001, finStart + 0.35);
      finOsc.connect(fg);
      finNoise.connect(fg);
      fg.connect(master);
      finOsc.start(finStart);
      finNoise.start(finStart);
      finOsc.stop(finStart + 0.36);
      return;
    }

    // cheer — bouncy pop chord + playful ascending sparkle notes
    const cheerNotes = [587.33, 739.99, 880, 1174.66];
    cheerNotes.forEach((freq, idx) => {
      const start = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.04, start + 0.14);
      g.gain.setValueAtTime(0.001, start);
      g.gain.exponentialRampToValueAtTime(0.22, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.26);
      osc.connect(g);
      g.connect(master);
      osc.start(start);
      osc.stop(start + 0.28);
    });
  } catch {
    // Ignore autoplay or AudioContext lifecycle errors
  }
}
