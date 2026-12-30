export const VOICE_MSG_PREFIX = '[VOICE_MSG:';
export const MAX_VOICE_MESSAGE_SECONDS = 25;
export const VOICE_WAV_SAMPLE_RATE = 32000;

export interface VoiceMessagePayload {
  url: string;
  durationSec: number;
  mimeType?: string;
  waveform?: number[];
  storagePath?: string;
}

export function isValidVoiceAudioUrl(url?: string | null): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  // Never persist or treat temporary browser-local blob: URLs as valid voice sources
  if (trimmed.toLowerCase().startsWith('blob:')) return false;
  return (
    trimmed.startsWith('data:audio/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

export function formatVoiceMessageToken(payload: VoiceMessagePayload): string {
  const safePayload: VoiceMessagePayload = {
    url: isValidVoiceAudioUrl(payload.url) ? payload.url.trim() : '',
    durationSec: Math.max(
      1,
      Math.min(MAX_VOICE_MESSAGE_SECONDS, Math.round(payload.durationSec))
    ),
    ...(payload.mimeType ? { mimeType: payload.mimeType } : {}),
    ...(payload.waveform && payload.waveform.length > 0
      ? { waveform: payload.waveform }
      : {}),
    ...(payload.storagePath ? { storagePath: payload.storagePath } : {}),
  };
  return `${VOICE_MSG_PREFIX}${JSON.stringify(safePayload)}]`;
}

export function parseVoiceMessageToken(
  content?: string | null
): VoiceMessagePayload | null {
  if (typeof content !== 'string') return null;
  const trimmed = content.trim();
  if (!trimmed.startsWith(VOICE_MSG_PREFIX) || !trimmed.endsWith(']')) {
    return null;
  }
  try {
    const json = trimmed.slice(VOICE_MSG_PREFIX.length, -1);
    const parsed = JSON.parse(json) as Partial<VoiceMessagePayload>;
    if (!parsed || typeof parsed.durationSec !== 'number') {
      return null;
    }
    return {
      url: isValidVoiceAudioUrl(parsed.url) ? parsed.url.trim() : '',
      durationSec: Math.max(
        1,
        Math.min(MAX_VOICE_MESSAGE_SECONDS, Math.round(parsed.durationSec))
      ),
      mimeType: typeof parsed.mimeType === 'string' ? parsed.mimeType : undefined,
      waveform: Array.isArray(parsed.waveform)
        ? parsed.waveform.filter((n): n is number => typeof n === 'number')
        : undefined,
      storagePath:
        typeof parsed.storagePath === 'string' && parsed.storagePath.trim()
          ? parsed.storagePath.trim()
          : undefined,
    };
  } catch {
    return null;
  }
}

export function formatVoiceDuration(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode audio clip.'));
      }
    };
    reader.onerror = () => reject(new Error('Unable to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const meta = dataUrl.slice(0, commaIdx);
    const body = dataUrl.slice(commaIdx + 1);
    if (meta.includes(';base64')) {
      const binary = window.atob(body);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes.buffer;
    }
    const decoded = decodeURIComponent(body);
    const bytes = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i++) {
      bytes[i] = decoded.charCodeAt(i);
    }
    return bytes.buffer;
  } catch {
    return null;
  }
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const meta = dataUrl.slice(5, commaIdx); // strip "data:"
    const mime = meta.split(';')[0] || 'audio/wav';
    const buffer = dataUrlToArrayBuffer(dataUrl);
    if (!buffer) return null;
    return new Blob([buffer], { type: mime });
  } catch {
    return null;
  }
}

export function pickSupportedAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // Ignore probe error
    }
  }
  return undefined;
}

function writeAsciiString(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/**
 * Anti-aliased linear interpolation resampling + 16-bit mono PCM WAV encoding
 * at targetSampleRate (default 32kHz wideband clarity).
 */
export function encodePcmSamplesToWav(
  monoSamples: Float32Array,
  sourceSampleRate: number,
  targetSampleRate = VOICE_WAV_SAMPLE_RATE
): Blob {
  let samples: Float32Array;
  const safeSourceRate = sourceSampleRate > 0 ? sourceSampleRate : targetSampleRate;

  if (safeSourceRate === targetSampleRate || monoSamples.length === 0) {
    samples = monoSamples;
  } else {
    const ratio = safeSourceRate / targetSampleRate;
    const outputLength = Math.max(1, Math.round(monoSamples.length / ratio));
    samples = new Float32Array(outputLength);
    for (let i = 0; i < outputLength; i++) {
      const exactPos = i * ratio;
      const idx0 = Math.floor(exactPos);
      const idx1 = Math.min(monoSamples.length - 1, idx0 + 1);
      const frac = exactPos - idx0;
      const s0 = monoSamples[Math.min(monoSamples.length - 1, idx0)] ?? 0;
      const s1 = monoSamples[idx1] ?? s0;
      // Gentle anti-alias averaging when downsampling steeply alongside linear interpolation
      if (ratio > 1.5) {
        const winStart = Math.max(0, Math.floor(exactPos - ratio * 0.35));
        const winEnd = Math.min(monoSamples.length, Math.ceil(exactPos + ratio * 0.35));
        let sum = s0 * (1 - frac) + s1 * frac;
        let count = 1;
        for (let k = winStart; k < winEnd; k++) {
          sum += monoSamples[k];
          count += 1;
        }
        samples[i] = sum / count;
      } else {
        samples[i] = s0 * (1 - frac) + s1 * frac;
      }
    }
  }

  const numChannels = 1;
  const bitsPerSample = 16;
  const blockAlign = numChannels * (bitsPerSample / 8);
  const byteRate = targetSampleRate * blockAlign;
  const dataLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  writeAsciiString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeAsciiString(view, 8, 'WAVE');
  writeAsciiString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, targetSampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAsciiString(view, 36, 'data');
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(
      offset,
      clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff),
      true
    );
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function encodePcmChunksToWav(
  chunks: Float32Array[],
  sourceSampleRate: number,
  targetSampleRate = VOICE_WAV_SAMPLE_RATE
): Blob {
  let totalLength = 0;
  for (const chunk of chunks) {
    totalLength += chunk.length;
  }
  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return encodePcmSamplesToWav(merged, sourceSampleRate, targetSampleRate);
}

/**
 * Decodes any browser-recorded Blob (WebM/MP4/OGG/etc.) using Web Audio API
 * and converts it into a universal mono 16kHz 16-bit PCM WAV Blob.
 */
export async function convertAudioBlobToWav(
  blob: Blob,
  targetSampleRate = VOICE_WAV_SAMPLE_RATE
): Promise<Blob> {
  if (blob.type === 'audio/wav' || blob.type === 'audio/wave') {
    return blob;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return blob;
  }

  const ctx = new AudioCtx();
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const channelCount = audioBuffer.numberOfChannels;
    const frameCount = audioBuffer.length;
    const mono = new Float32Array(frameCount);

    if (channelCount === 1) {
      mono.set(audioBuffer.getChannelData(0));
    } else if (channelCount > 1) {
      for (let ch = 0; ch < channelCount; ch++) {
        const chData = audioBuffer.getChannelData(ch);
        for (let i = 0; i < frameCount; i++) {
          mono[i] += chData[i] / channelCount;
        }
      }
    }

    return encodePcmSamplesToWav(mono, audioBuffer.sampleRate, targetSampleRate);
  } finally {
    if (ctx.state !== 'closed') {
      await ctx.close().catch(() => undefined);
    }
  }
}
