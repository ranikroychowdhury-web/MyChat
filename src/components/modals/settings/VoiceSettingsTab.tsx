import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Headphones,
  Keyboard,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Volume2,
  Waves,
} from 'lucide-react';
import {
  formatSingleKeyLabel,
  readNoiseFilterEnabled,
  readVoiceInputMode,
  saveUserPreferences,
  useUserPreferences,
  writeNoiseFilterEnabled,
  writeVoiceInputMode,
} from '../../../utils/userPreferences';
import { cn } from '../../../lib/cn';

interface VoiceSettingsTabProps {
  noiseSuppressionSetting: boolean;
  onToggleSetting: (patch: { noiseSuppression: boolean }) => Promise<void>;
}

interface AudioDeviceOption {
  deviceId: string;
  label: string;
}

export function VoiceSettingsTab({
  noiseSuppressionSetting,
  onToggleSetting,
}: VoiceSettingsTabProps) {
  const prefs = useUserPreferences();
  const [voiceMode, setVoiceMode] = useState<'open' | 'ptt'>(readVoiceInputMode);
  const [noiseGateEnabled, setNoiseGateEnabled] = useState<boolean>(readNoiseFilterEnabled);
  const [inputDevices, setInputDevices] = useState<AudioDeviceOption[]>([]);
  const [outputDevices, setOutputDevices] = useState<AudioDeviceOption[]>([]);
  const [deviceStatusNote, setDeviceStatusNote] = useState<string | null>(null);
  const [refreshingDevices, setRefreshingDevices] = useState(false);

  const [capturingPttKey, setCapturingPttKey] = useState(false);

  const [micTesting, setMicTesting] = useState(false);
  const [micTestLevel, setMicTestLevel] = useState(0);
  const [micTestError, setMicTestError] = useState<string | null>(null);

  const testStreamRef = useRef<MediaStream | null>(null);
  const testCtxRef = useRef<AudioContext | null>(null);
  const testTimerRef = useRef<number | null>(null);
  const inputVolumeRef = useRef(prefs.voiceInputVolume);
  inputVolumeRef.current = prefs.voiceInputVolume;

  const stopMicTest = useCallback(() => {
    if (testTimerRef.current !== null) {
      window.clearInterval(testTimerRef.current);
      testTimerRef.current = null;
    }
    testStreamRef.current?.getTracks().forEach((t) => t.stop());
    testStreamRef.current = null;
    if (testCtxRef.current) {
      void testCtxRef.current.close().catch(() => undefined);
      testCtxRef.current = null;
    }
    setMicTesting(false);
    setMicTestLevel(0);
  }, []);

  const refreshDevices = useCallback(async (requestPermissionFirst = false) => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      setDeviceStatusNote('Device selection is not supported in this browser.');
      return;
    }

    setRefreshingDevices(true);
    setDeviceStatusNote(null);
    try {
      if (requestPermissionFirst && navigator.mediaDevices.getUserMedia) {
        try {
          const temp = await navigator.mediaDevices.getUserMedia({ audio: true });
          temp.getTracks().forEach((t) => t.stop());
        } catch {
          setDeviceStatusNote(
            'Microphone permission was not granted; showing generic device slots.'
          );
        }
      }

      const list = await navigator.mediaDevices.enumerateDevices();
      const inputs: AudioDeviceOption[] = [];
      const outputs: AudioDeviceOption[] = [];
      let unlabeledCount = 0;

      list.forEach((d) => {
        if (d.kind === 'audioinput') {
          if (!d.label) unlabeledCount += 1;
          inputs.push({
            deviceId: d.deviceId,
            label: d.label || `Microphone ${inputs.length + 1}`,
          });
        } else if (d.kind === 'audiooutput') {
          outputs.push({
            deviceId: d.deviceId,
            label: d.label || `Speaker / Headphones ${outputs.length + 1}`,
          });
        }
      });

      setInputDevices(inputs);
      setOutputDevices(outputs);

      if (unlabeledCount > 0 && !requestPermissionFirst) {
        setDeviceStatusNote(
          'Click "Refresh & Grant Mic" to display exact hardware device names.'
        );
      }
    } catch {
      setDeviceStatusNote('Unable to read media devices on this device.');
    } finally {
      setRefreshingDevices(false);
    }
  }, []);

  useEffect(() => {
    void refreshDevices(false);
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    const onChange = () => void refreshDevices(false);
    md?.addEventListener?.('devicechange', onChange);
    return () => {
      md?.removeEventListener?.('devicechange', onChange);
      stopMicTest();
    };
  }, [refreshDevices, stopMicTest]);

  useEffect(() => {
    if (!capturingPttKey) return;

    const handleKey = (e: KeyboardEvent) => {
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setCapturingPttKey(false);
        return;
      }
      const { code, label } = formatSingleKeyLabel(e);
      saveUserPreferences({ pttKeybindCode: code, pttKeybindLabel: label });
      setCapturingPttKey(false);
    };

    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [capturingPttKey]);

  const handleToggleMicTest = async () => {
    if (micTesting) {
      stopMicTest();
      return;
    }
    setMicTestError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicTestError('Microphone testing is unavailable in this browser.');
      return;
    }

    try {
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: prefs.voiceEchoCancellation,
        noiseSuppression: noiseGateEnabled,
        autoGainControl: noiseGateEnabled,
        ...(prefs.voiceInputDeviceId
          ? { deviceId: { ideal: prefs.voiceInputDeviceId } }
          : {}),
      };

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: false,
      });
      testStreamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        setMicTestError('Web Audio API is unavailable for level metering.');
        stopMicTest();
        return;
      }

      const ctx = new AudioCtx();
      testCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => undefined);
      }

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.55;
      source.connect(analyser);

      const dataBuf = new Uint8Array(analyser.frequencyBinCount);
      setMicTesting(true);
      void refreshDevices(false);

      testTimerRef.current = window.setInterval(() => {
        analyser.getByteTimeDomainData(dataBuf);
        let sumSq = 0;
        for (let i = 0; i < dataBuf.length; i++) {
          const norm = (dataBuf[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / dataBuf.length);
        const gainFactor = Math.max(0.1, inputVolumeRef.current / 100);
        const scaled = Math.min(100, Math.round(rms * 340 * gainFactor));
        setMicTestLevel(scaled);
      }, 65);
    } catch (err) {
      setMicTestError(
        err instanceof Error
          ? `Could not access microphone: ${err.message}`
          : 'Could not access microphone.'
      );
      stopMicTest();
    }
  };

  const handleToggleNoiseGate = async (next: boolean) => {
    setNoiseGateEnabled(next);
    writeNoiseFilterEnabled(next);
    await onToggleSetting({ noiseSuppression: next });
  };

  const handleVoiceModeSwitch = (mode: 'open' | 'ptt') => {
    setVoiceMode(mode);
    writeVoiceInputMode(mode);
  };

  return (
    <div className="space-y-4">
      {/* Input & Output Device Selector */}
      <div className="rounded-2xl border border-[#9D4EDD]/30 bg-[#1E1B2E] p-4 shadow-lg">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Headphones className="h-4 w-4 text-[#c77dff]" />
            <h4 className="text-sm font-bold text-white">Input &amp; Output Devices</h4>
          </div>
          <button
            type="button"
            disabled={refreshingDevices}
            onClick={() => void refreshDevices(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#9D4EDD]/35 bg-[#121218] px-2.5 py-1.5 text-[11px] font-semibold text-purple-200 transition hover:border-[#9D4EDD] hover:text-white disabled:opacity-60"
          >
            <RefreshCw className={cn('h-3 w-3', refreshingDevices && 'animate-spin')} />
            Refresh &amp; Grant Mic
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Input Device (Microphone)
            </label>
            <select
              value={prefs.voiceInputDeviceId}
              onChange={(e) => saveUserPreferences({ voiceInputDeviceId: e.target.value })}
              className="w-full rounded-xl border border-violet-500/25 bg-[#121218] px-3 py-2 text-xs text-white focus:border-[#9D4EDD] focus:outline-none"
            >
              <option value="">Default System Microphone</option>
              {inputDevices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Output Device (Speaker)
            </label>
            <select
              value={prefs.voiceOutputDeviceId}
              onChange={(e) => saveUserPreferences({ voiceOutputDeviceId: e.target.value })}
              className="w-full rounded-xl border border-violet-500/25 bg-[#121218] px-3 py-2 text-xs text-white focus:border-[#9D4EDD] focus:outline-none"
            >
              <option value="">Default System Speaker</option>
              {outputDevices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {deviceStatusNote && (
          <p className="mt-2 text-[11px] text-zinc-400">{deviceStatusNote}</p>
        )}
      </div>

      {/* Input Volume + Noise Suppression + Echo Cancellation */}
      <div className="rounded-2xl border border-violet-500/20 bg-[#1E1B2E] p-4 space-y-3.5">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-[#c77dff]" />
              <span className="text-sm font-semibold text-white">Input Volume (Mic Gain)</span>
            </div>
            <span className="rounded-md bg-[#121218] px-2 py-0.5 font-mono text-xs font-bold text-[#e0aaff]">
              {prefs.voiceInputVolume}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={200}
            step={5}
            value={prefs.voiceInputVolume}
            onChange={(e) =>
              saveUserPreferences({ voiceInputVolume: Number(e.target.value) })
            }
            className="w-full cursor-pointer accent-[#9D4EDD]"
          />
          <div className="mt-0.5 flex justify-between text-[10px] text-zinc-500">
            <span>0% (Mute)</span>
            <span>100% (Normal)</span>
            <span>200% (Boost)</span>
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-violet-500/15 bg-[#121218] p-3.5">
          <div className="flex items-start gap-2.5">
            <Waves className="mt-0.5 h-4 w-4 shrink-0 text-[#c77dff]" />
            <div>
              <p className="text-xs font-semibold text-white">
                Noise Gate &amp; Suppression
              </p>
              <p className="text-[11px] text-zinc-400">
                Automatically filter out fan hum, keyboard clicks, and ambient noise.
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={noiseGateEnabled && noiseSuppressionSetting}
            onChange={(e) => void handleToggleNoiseGate(e.target.checked)}
            className="h-4 w-4 accent-[#9D4EDD]"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-violet-500/15 bg-[#121218] p-3.5">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div>
              <p className="text-xs font-semibold text-white">Echo Cancellation</p>
              <p className="text-[11px] text-zinc-400">
                Prevent speaker audio and game sound from looping back into your mic.
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={prefs.voiceEchoCancellation}
            onChange={(e) =>
              saveUserPreferences({ voiceEchoCancellation: e.target.checked })
            }
            className="h-4 w-4 accent-[#9D4EDD]"
          />
        </label>
      </div>

      {/* Push-to-Talk Mode & Keybind */}
      <div className="rounded-2xl border border-violet-500/20 bg-[#1E1B2E] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Keyboard className="h-4 w-4 text-[#c77dff]" />
          <div>
            <p className="text-sm font-semibold text-white">Input Mode (Voice Activity vs PTT)</p>
            <p className="text-[11px] text-zinc-400">
              Syncs live with the Voice Lobby Hold-to-Talk bar.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleVoiceModeSwitch('open')}
            className={cn(
              'rounded-xl border px-3 py-2 text-xs font-semibold transition',
              voiceMode === 'open'
                ? 'border-[#9D4EDD] bg-[#9D4EDD]/25 text-white shadow-[0_0_12px_rgba(157,78,221,0.3)]'
                : 'border-violet-500/20 bg-[#121218] text-zinc-400 hover:text-zinc-200'
            )}
          >
            Voice Activity (Open Mic)
          </button>
          <button
            type="button"
            onClick={() => handleVoiceModeSwitch('ptt')}
            className={cn(
              'rounded-xl border px-3 py-2 text-xs font-semibold transition',
              voiceMode === 'ptt'
                ? 'border-[#9D4EDD] bg-[#9D4EDD]/25 text-white shadow-[0_0_12px_rgba(157,78,221,0.3)]'
                : 'border-violet-500/20 bg-[#121218] text-zinc-400 hover:text-zinc-200'
            )}
          >
            Push-to-Talk (PTT)
          </button>
        </div>

        <div
          data-keybind-capture={capturingPttKey ? 'true' : undefined}
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-500/15 bg-[#121218] px-3.5 py-2.5"
        >
          <div>
            <p className="text-xs font-semibold text-white">Desktop PTT Keybind</p>
            <p className="text-[11px] text-zinc-400">
              Hold this key while in Voice Lobby to transmit audio.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCapturingPttKey((v) => !v)}
              className={cn(
                'min-w-[92px] rounded-lg border px-3 py-1.5 font-mono text-xs font-bold transition',
                capturingPttKey
                  ? 'animate-pulse border-[#c77dff] bg-[#9D4EDD]/30 text-white'
                  : 'border-[#9D4EDD]/45 bg-[#1E1B2E] text-[#e0aaff] hover:border-[#9D4EDD]'
              )}
            >
              {capturingPttKey ? 'Press key...' : prefs.pttKeybindLabel}
            </button>
            {prefs.pttKeybindCode !== 'Space' && (
              <button
                type="button"
                title="Reset to Space"
                onClick={() =>
                  saveUserPreferences({ pttKeybindCode: 'Space', pttKeybindLabel: 'Space' })
                }
                className="rounded-lg border border-zinc-700 bg-[#1E1B2E] p-1.5 text-zinc-300 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Mic Test */}
      <div className="rounded-2xl border border-[#9D4EDD]/30 bg-[#1E1B2E] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-white">Live Mic Test</p>
            <p className="text-[11px] text-zinc-400">
              Verify your selected microphone and Noise Gate level right inside settings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleToggleMicTest()}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition',
              micTesting
                ? 'border border-rose-500/45 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                : 'bg-[#9D4EDD] text-white shadow-[0_0_16px_rgba(157,78,221,0.45)] hover:brightness-110'
            )}
          >
            {micTesting ? (
              <>
                <MicOff className="h-3.5 w-3.5" />
                Stop Test
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5" />
                Let&apos;s Check
              </>
            )}
          </button>
        </div>

        <div className="mt-3 rounded-xl border border-violet-500/20 bg-[#121218] p-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="font-medium text-zinc-300">
              {micTesting ? 'Listening to microphone...' : 'Click "Let’s Check" to test'}
            </span>
            <span className="font-mono font-semibold text-[#e0aaff]">
              {micTestLevel}%
            </span>
          </div>
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-[#1E1B2E]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#9D4EDD] via-fuchsia-400 to-emerald-400 transition-[width] duration-75"
              style={{ width: `${micTestLevel}%` }}
            />
            {noiseGateEnabled && (
              <div
                title="Noise Gate threshold"
                className="pointer-events-none absolute inset-y-0 left-[14%] w-0.5 bg-white/80"
              />
            )}
          </div>
        </div>

        {micTestError && (
          <p className="mt-2 text-xs text-rose-300">{micTestError}</p>
        )}
      </div>
    </div>
  );
}
