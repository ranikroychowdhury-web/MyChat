export type VoiceFxMode = 'normal' | 'robot' | 'deep_bass' | 'chipmunk' | 'radio';

export interface VoiceFxOption {
  id: VoiceFxMode;
  label: string;
  shortLabel: string;
  description: string;
  emoji: string;
}

export const VOICE_FX_OPTIONS: VoiceFxOption[] = [
  {
    id: 'normal',
    label: 'Normal',
    shortLabel: 'Normal',
    description: 'Clean studio mic pass-through',
    emoji: '🎙️',
  },
  {
    id: 'robot',
    label: 'Robot',
    shortLabel: 'Robot',
    description: 'Metallic ring modulation & synth tone',
    emoji: '🤖',
  },
  {
    id: 'deep_bass',
    label: 'Deep Bass',
    shortLabel: 'Deep Bass',
    description: 'Low-shelf boost & deep pitch drop',
    emoji: '🔊',
  },
  {
    id: 'chipmunk',
    label: 'Chipmunk',
    shortLabel: 'Chipmunk',
    description: 'Upward pitch shift & bright tone',
    emoji: '🐿️',
  },
  {
    id: 'radio',
    label: 'Radio Announcer',
    shortLabel: 'Radio',
    description: '300Hz–3400Hz broadcast warmth',
    emoji: '📻',
  },
];

export const VOICE_FX_STORAGE_KEY = 'mychat_voice_fx_mode';

export function readStoredVoiceFxMode(): VoiceFxMode {
  if (typeof window === 'undefined') return 'normal';
  try {
    const val = window.localStorage.getItem(VOICE_FX_STORAGE_KEY);
    if (
      val === 'normal' ||
      val === 'robot' ||
      val === 'deep_bass' ||
      val === 'chipmunk' ||
      val === 'radio'
    ) {
      return val;
    }
    return 'normal';
  } catch {
    return 'normal';
  }
}

export function writeStoredVoiceFxMode(mode: VoiceFxMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_FX_STORAGE_KEY, mode);
  } catch {
    // Ignore storage access errors
  }
}

function createWarmthDistortionCurve(drive = 18): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + drive) * x * 20 * deg) / (Math.PI + drive * Math.abs(x));
  }
  return curve;
}

/**
 * Dual-tap overlapping Hann-windowed ring-buffer pitch shifter.
 * Runs inside ScriptProcessorNode only when Deep Bass or Chipmunk is active.
 */
class RingBufferPitchShifter {
  private readonly bufSize = 4096;
  private readonly windowLen = 1024;
  private readonly ring = new Float32Array(4096);
  private writeIdx = 0;
  private phase = 0;
  public pitchRatio = 1.0;

  process(input: Float32Array, output: Float32Array): void {
    const n = input.length;
    const ratio = this.pitchRatio;
    const delayRate = 1.0 - ratio;
    const win = this.windowLen;

    for (let i = 0; i < n; i++) {
      this.ring[this.writeIdx] = input[i];

      const p1 = this.phase;
      const p2 = (this.phase + 0.5) % 1.0;

      const d1 = p1 * win + 16;
      const d2 = p2 * win + 16;

      const w1 = 0.5 * (1.0 - Math.cos(2.0 * Math.PI * p1));
      const w2 = 0.5 * (1.0 - Math.cos(2.0 * Math.PI * p2));

      const s1 = this.readInterpolated(d1);
      const s2 = this.readInterpolated(d2);

      output[i] = s1 * w1 + s2 * w2;

      this.writeIdx = (this.writeIdx + 1) % this.bufSize;
      this.phase += delayRate / win;
      if (this.phase >= 1.0) this.phase -= 1.0;
      if (this.phase < 0.0) this.phase += 1.0;
    }
  }

  private readInterpolated(delaySamples: number): number {
    let idx = this.writeIdx - delaySamples;
    while (idx < 0) idx += this.bufSize;
    while (idx >= this.bufSize) idx -= this.bufSize;

    const i0 = Math.floor(idx) % this.bufSize;
    const i1 = (i0 + 1) % this.bufSize;
    const frac = idx - Math.floor(idx);
    return this.ring[i0] * (1 - frac) + this.ring[i1] * frac;
  }
}

export class VoiceFxAudioProcessor {
  private ctx: AudioContext | null = null;
  private destination: MediaStreamAudioDestinationNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private rawInputStream: MediaStream | null = null;
  private currentMode: VoiceFxMode = 'normal';

  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private robotOutGain: GainNode | null = null;
  private pitchOutGain: GainNode | null = null;
  private radioOutGain: GainNode | null = null;

  private robotOsc: OscillatorNode | null = null;
  private pitchProcessor: ScriptProcessorNode | null = null;
  private pitchShifter = new RingBufferPitchShifter();
  private pitchLowShelf: BiquadFilterNode | null = null;
  private pitchHighPass: BiquadFilterNode | null = null;
  private pitchLowPass: BiquadFilterNode | null = null;

  constructor(initialMode: VoiceFxMode = 'normal') {
    this.currentMode = initialMode;
  }

  public getRawStream(): MediaStream | null {
    return this.rawInputStream;
  }

  public getProcessedStream(): MediaStream | null {
    return this.destination?.stream ?? null;
  }

  public attachMicrophoneStream(micStream: MediaStream): MediaStream {
    if (typeof window === 'undefined') return micStream;
    const audioTracks = micStream.getAudioTracks();
    if (audioTracks.length === 0) return micStream;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return micStream;

    try {
      this.cleanupGraphOnly();
      this.rawInputStream = micStream;

      const ctx = new AudioCtx();
      this.ctx = ctx;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }

      const source = ctx.createMediaStreamSource(new MediaStream([audioTracks[0]]));
      const destination = ctx.createMediaStreamDestination();
      const master = ctx.createGain();
      master.gain.value = 1.0;

      // 1) Normal dry bypass branch
      const dryGain = ctx.createGain();
      source.connect(dryGain);
      dryGain.connect(master);

      // 2) Robot branch (ring modulation + metallic bandpass)
      const robotCarrier = ctx.createGain();
      robotCarrier.gain.value = 0.5;
      const robotOsc = ctx.createOscillator();
      robotOsc.type = 'sine';
      robotOsc.frequency.value = 58;
      const robotModDepth = ctx.createGain();
      robotModDepth.gain.value = 0.5;
      robotOsc.connect(robotModDepth);
      robotModDepth.connect(robotCarrier.gain);

      const robotBandpass = ctx.createBiquadFilter();
      robotBandpass.type = 'bandpass';
      robotBandpass.frequency.value = 1350;
      robotBandpass.Q.value = 1.4;

      const robotOutGain = ctx.createGain();
      source.connect(robotCarrier);
      robotCarrier.connect(robotBandpass);
      robotBandpass.connect(robotOutGain);
      robotOutGain.connect(master);
      robotOsc.start();

      // 3) Pitch-shifted branch (Deep Bass & Chipmunk)
      const pitchProcessor = ctx.createScriptProcessor(1024, 1, 1);
      pitchProcessor.onaudioprocess = (ev) => {
        const inputData = ev.inputBuffer.getChannelData(0);
        const outputData = ev.outputBuffer.getChannelData(0);
        if (this.currentMode !== 'deep_bass' && this.currentMode !== 'chipmunk') {
          outputData.fill(0);
          return;
        }
        this.pitchShifter.process(inputData, outputData);
      };

      const pitchHighPass = ctx.createBiquadFilter();
      pitchHighPass.type = 'highpass';
      pitchHighPass.frequency.value = 60;

      const pitchLowShelf = ctx.createBiquadFilter();
      pitchLowShelf.type = 'lowshelf';
      pitchLowShelf.frequency.value = 190;
      pitchLowShelf.gain.value = 0;

      const pitchLowPass = ctx.createBiquadFilter();
      pitchLowPass.type = 'lowpass';
      pitchLowPass.frequency.value = 12000;

      const pitchOutGain = ctx.createGain();
      source.connect(pitchProcessor);
      pitchProcessor.connect(pitchHighPass);
      pitchHighPass.connect(pitchLowShelf);
      pitchLowShelf.connect(pitchLowPass);
      pitchLowPass.connect(pitchOutGain);
      pitchOutGain.connect(master);

      // 4) Radio Announcer branch (300Hz-3400Hz + subtle warmth + compression)
      const radioHp = ctx.createBiquadFilter();
      radioHp.type = 'highpass';
      radioHp.frequency.value = 300;
      const radioLp = ctx.createBiquadFilter();
      radioLp.type = 'lowpass';
      radioLp.frequency.value = 3400;

      const radioShaper = ctx.createWaveShaper();
      radioShaper.curve = createWarmthDistortionCurve(14);
      radioShaper.oversample = '2x';

      const radioComp = ctx.createDynamicsCompressor();
      radioComp.threshold.value = -24;
      radioComp.knee.value = 18;
      radioComp.ratio.value = 6;
      radioComp.attack.value = 0.004;
      radioComp.release.value = 0.15;

      const radioOutGain = ctx.createGain();
      source.connect(radioHp);
      radioHp.connect(radioLp);
      radioLp.connect(radioShaper);
      radioShaper.connect(radioComp);
      radioComp.connect(radioOutGain);
      radioOutGain.connect(master);

      master.connect(destination);

      this.sourceNode = source;
      this.destination = destination;
      this.masterGain = master;
      this.dryGain = dryGain;
      this.robotOutGain = robotOutGain;
      this.pitchOutGain = pitchOutGain;
      this.radioOutGain = radioOutGain;
      this.robotOsc = robotOsc;
      this.pitchProcessor = pitchProcessor;
      this.pitchLowShelf = pitchLowShelf;
      this.pitchHighPass = pitchHighPass;
      this.pitchLowPass = pitchLowPass;

      this.setMode(this.currentMode);

      const processedTrack = destination.stream.getAudioTracks()[0];
      if (!processedTrack) return micStream;

      const outStream = new MediaStream([processedTrack]);
      micStream.getVideoTracks().forEach((vt) => outStream.addTrack(vt));
      return outStream;
    } catch {
      return micStream;
    }
  }

  public setMode(mode: VoiceFxMode): void {
    this.currentMode = mode;
    if (!this.ctx) return;

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }

    const now = this.ctx.currentTime;
    const setGain = (node: GainNode | null, target: number) => {
      if (!node) return;
      try {
        node.gain.setTargetAtTime(target, now, 0.015);
      } catch {
        node.gain.value = target;
      }
    };

    setGain(this.dryGain, mode === 'normal' ? 1.0 : 0.0);
    setGain(this.robotOutGain, mode === 'robot' ? 1.35 : 0.0);
    setGain(
      this.pitchOutGain,
      mode === 'deep_bass' ? 1.35 : mode === 'chipmunk' ? 1.25 : 0.0
    );
    setGain(this.radioOutGain, mode === 'radio' ? 1.25 : 0.0);

    if (mode === 'deep_bass') {
      this.pitchShifter.pitchRatio = 0.72;
      if (this.pitchHighPass) this.pitchHighPass.frequency.value = 50;
      if (this.pitchLowShelf) this.pitchLowShelf.gain.value = 9;
      if (this.pitchLowPass) this.pitchLowPass.frequency.value = 2600;
    } else if (mode === 'chipmunk') {
      this.pitchShifter.pitchRatio = 1.45;
      if (this.pitchHighPass) this.pitchHighPass.frequency.value = 240;
      if (this.pitchLowShelf) this.pitchLowShelf.gain.value = -4;
      if (this.pitchLowPass) this.pitchLowPass.frequency.value = 11000;
    }
  }

  private cleanupGraphOnly(): void {
    try {
      this.robotOsc?.stop();
    } catch {
      // Ignore oscillator stop errors
    }
    this.robotOsc = null;

    if (this.pitchProcessor) {
      this.pitchProcessor.onaudioprocess = null;
      try {
        this.pitchProcessor.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      this.pitchProcessor = null;
    }

    try {
      this.sourceNode?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    this.sourceNode = null;

    try {
      this.masterGain?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    this.masterGain = null;
    this.dryGain = null;
    this.robotOutGain = null;
    this.pitchOutGain = null;
    this.radioOutGain = null;
    this.pitchLowShelf = null;
    this.pitchHighPass = null;
    this.pitchLowPass = null;
    this.destination = null;

    if (this.ctx) {
      const toClose = this.ctx;
      this.ctx = null;
      void toClose.close().catch(() => undefined);
    }
  }

  public dispose(): void {
    this.cleanupGraphOnly();
    this.rawInputStream = null;
  }
}
