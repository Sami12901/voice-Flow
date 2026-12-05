import { useCallback, useEffect, useRef, useState } from 'react';
import { computeRmsDb, evaluateVadFrame, RingAudioBuffer } from '../core/audioMath';
import { buildInitialPrompt, runCleanupPipeline, type CleanupResult } from '../core/cleanup';
import type {
  DictationStyle,
  DictionaryEntry,
  GoldenFixture,
  LanguageMode,
  OverlayState,
  SettingsConfig,
  SnippetEntry,
} from '../core/types';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}

export interface DictationOutputEvent {
  rawText: string;
  cleanup: CleanupResult;
  durationMs: number;
  language: LanguageMode;
  style: DictationStyle;
  appName: string;
}

interface UseDictationEngineProps {
  settings: SettingsConfig;
  dictionary: DictionaryEntry[];
  snippets: SnippetEntry[];
  activeAppName: string;
  activeStyle: DictationStyle;
  onResult: (event: DictationOutputEvent) => void;
}

function mapLanguageToBcp47(lang: LanguageMode): string {
  switch (lang) {
    case 'bn':
      return 'bn-BD';
    case 'hi':
      return 'hi-IN';
    case 'ar':
      return 'ar-SA';
    case 'es':
      return 'es-ES';
    case 'en':
    case 'auto':
    case 'mixed':
    default:
      return 'en-US';
  }
}

export function useDictationEngine({
  settings,
  dictionary,
  snippets,
  activeAppName,
  activeStyle,
  onResult,
}: UseDictationEngineProps) {
  const [overlayState, setOverlayState] = useState<OverlayState>('idle');
  const [partialText, setPartialText] = useState('');
  const [statusNote, setStatusNote] = useState('Ready · Hold hotkey or click Speak');
  const [isHandsFree, setIsHandsFree] = useState(false);
  const [micPermission, setMicPermission] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('default');
  const [waveformBars, setWaveformBars] = useState<number[]>(() => Array(20).fill(0.08));
  const [vadDb, setVadDb] = useState<number>(-90);
  const [vadSpeechActive, setVadSpeechActive] = useState<boolean>(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const preRollRef = useRef<RingAudioBuffer>(new RingAudioBuffer(4800));
  const startTimeRef = useRef<number>(0);
  const transcriptAccRef = useRef<string>('');
  const interimAccRef = useRef<string>('');
  const isRecordingRef = useRef<boolean>(false);
  const simTimersRef = useRef<number[]>([]);

  const playChime = useCallback(
    (kind: 'start' | 'stop' | 'cancel') => {
      if (!settings.audioFeedback) return;
      try {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const now = ctx.currentTime;
        if (kind === 'start') {
          osc.frequency.setValueAtTime(520, now);
          osc.frequency.exponentialRampToValueAtTime(740, now + 0.08);
        } else if (kind === 'stop') {
          osc.frequency.setValueAtTime(660, now);
          osc.frequency.exponentialRampToValueAtTime(480, now + 0.09);
        } else {
          osc.frequency.setValueAtTime(340, now);
          osc.frequency.exponentialRampToValueAtTime(220, now + 0.11);
        }
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.13);
        window.setTimeout(() => {
          void ctx.close();
        }, 200);
      } catch {
        // Ignore audio context restriction before user gesture
      }
    },
    [settings.audioFeedback]
  );

  const refreshAudioDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setAudioDevices(devices.filter((d) => d.kind === 'audioinput'));
    } catch {
      // Ignore permission restrictions
    }
  }, []);

  useEffect(() => {
    void refreshAudioDevices();
  }, [refreshAudioDevices]);

  const stopMediaLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setWaveformBars(Array(20).fill(0.08));
    setVadSpeechActive(false);
    setVadDb(-90);
  }, []);

  const clearSimTimers = useCallback(() => {
    for (const id of simTimersRef.current) {
      window.clearTimeout(id);
    }
    simTimersRef.current = [];
  }, []);

  const startRecording = useCallback(
    async (handsFreeMode = false) => {
      if (isRecordingRef.current) return;
      clearSimTimers();
      isRecordingRef.current = true;
      setIsHandsFree(handsFreeMode);
      transcriptAccRef.current = '';
      interimAccRef.current = '';
      startTimeRef.current = performance.now();
      setOverlayState('listening');
      setPartialText('');
      setStatusNote(
        handsFreeMode
          ? 'Hands-free active · Press hotkey again or Esc to stop'
          : 'Listening · Release hotkey to clean & insert'
      );
      playChime('start');

      // Start Web Speech API if browser supports it
      const SpeechCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechCtor) {
        try {
          const rec = new SpeechCtor();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang = mapLanguageToBcp47(settings.activeLanguage);
          rec.onresult = (event) => {
            let finalSegment = '';
            let interimSegment = '';
            for (let i = event.resultIndex; i < event.results.length; i++) {
              const res = event.results[i];
              if (res.isFinal) {
                finalSegment += `${res[0].transcript} `;
              } else {
                interimSegment += res[0].transcript;
              }
            }
            if (finalSegment) {
              transcriptAccRef.current = `${transcriptAccRef.current} ${finalSegment}`.trim();
            }
            interimAccRef.current = interimSegment.trim();
            const combined = `${transcriptAccRef.current} ${interimAccRef.current}`.trim();
            setPartialText(combined);
          };
          rec.onerror = (err) => {
            if (err.error === 'not-allowed') {
              setMicPermission('denied');
            }
          };
          rec.start();
          recognitionRef.current = rec;
        } catch {
          recognitionRef.current = null;
        }
      }

      // Start Web Audio level meter + pre-roll ring buffer
      if (navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio:
              selectedDeviceId && selectedDeviceId !== 'default'
                ? { deviceId: { exact: selectedDeviceId } }
                : true,
          });
          setMicPermission('granted');
          void refreshAudioDevices();
          streamRef.current = stream;

          const ctx = new AudioContext();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          analyserRef.current = analyser;

          const pcm = new Float32Array(analyser.fftSize);
          const freq = new Uint8Array(analyser.frequencyBinCount);

          const sampleLoop = () => {
            if (!isRecordingRef.current || !analyserRef.current) return;
            analyserRef.current.getFloatTimeDomainData(pcm);
            analyserRef.current.getByteFrequencyData(freq);

            preRollRef.current.push(pcm);
            const { rms, db } = computeRmsDb(pcm);
            const vad = evaluateVadFrame(pcm, settings.vadThresholdDb);
            setVadDb(db);
            setVadSpeechActive(vad.isSpeech);

            const bars: number[] = [];
            for (let i = 0; i < 20; i++) {
              const bin = freq[Math.min(freq.length - 1, i * 2 + 1)] ?? 0;
              const norm = Math.max(0.08, Math.min(1, (bin / 255) * 0.85 + rms * 1.6));
              bars.push(Number(norm.toFixed(2)));
            }
            setWaveformBars(bars);
            rafRef.current = requestAnimationFrame(sampleLoop);
          };
          rafRef.current = requestAnimationFrame(sampleLoop);
        } catch {
          setMicPermission('denied');
          setStatusNote('Microphone unavailable · Use Golden Fixtures below to test pipeline');
        }
      }
    },
    [
      clearSimTimers,
      playChime,
      refreshAudioDevices,
      selectedDeviceId,
      settings.activeLanguage,
      settings.vadThresholdDb,
    ]
  );

  const stopAndProcess = useCallback(() => {
    if (!isRecordingRef.current) return;
    isRecordingRef.current = false;
    setIsHandsFree(false);
    playChime('stop');

    const elapsed = Math.max(350, Math.round(performance.now() - startTimeRef.current));
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    stopMediaLoop();

    const raw = `${transcriptAccRef.current} ${interimAccRef.current}`.trim();
    if (!raw) {
      setOverlayState('idle');
      setStatusNote(
        micPermission === 'denied'
          ? 'No microphone stream · Run a Golden Fixture to test cleanup'
          : 'No speech captured above VAD threshold'
      );
      return;
    }

    setOverlayState('processing');
    setStatusNote('Cleaning transcript...');

    // Keep initial_prompt computed for Whisper engine parity
    void buildInitialPrompt(dictionary);

    const cleanup = runCleanupPipeline({
      rawText: raw,
      style: activeStyle,
      toggles: settings.cleanup,
      dictionary,
      snippets,
    });

    onResult({
      rawText: raw,
      cleanup,
      durationMs: elapsed,
      language: settings.activeLanguage,
      style: activeStyle,
      appName: activeAppName,
    });

    setOverlayState('done');
    setPartialText(cleanup.finalText);
    setStatusNote(`Inserted in ${cleanup.latencyMs.toFixed(2)} ms`);
    window.setTimeout(() => {
      setOverlayState('idle');
    }, 1400);
  }, [
    activeAppName,
    activeStyle,
    dictionary,
    micPermission,
    onResult,
    playChime,
    settings.activeLanguage,
    settings.cleanup,
    snippets,
    stopMediaLoop,
  ]);

  const cancelRecording = useCallback(() => {
    clearSimTimers();
    if (!isRecordingRef.current && overlayState === 'idle') return;
    isRecordingRef.current = false;
    setIsHandsFree(false);
    playChime('cancel');
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    stopMediaLoop();
    setPartialText('');
    setOverlayState('idle');
    setStatusNote('Dictation cancelled (Esc)');
  }, [clearSimTimers, overlayState, playChime, stopMediaLoop]);

  /**
   * Streams a deterministic Golden Fixture through the exact same live overlay + cleanup pipeline.
   */
  const runFixtureSimulation = useCallback(
    (fixture: GoldenFixture) => {
      clearSimTimers();
      isRecordingRef.current = false;
      stopMediaLoop();

      setOverlayState('listening');
      setPartialText('');
      setStatusNote(`Streaming audio fixture: ${fixture.title}`);
      playChime('start');

      const words = fixture.rawTranscript.split(/\s+/).filter(Boolean);
      const chunkSteps = Math.min(5, Math.max(2, words.length));
      const stepDelay = 120;

      for (let step = 1; step <= chunkSteps; step++) {
        const timerId = window.setTimeout(() => {
          const upto = Math.ceil((words.length * step) / chunkSteps);
          setPartialText(words.slice(0, upto).join(' '));
          if (fixture.isSilenceOrNoise) {
            setVadDb(-68);
            setVadSpeechActive(false);
            setWaveformBars(Array.from({ length: 20 }, () => 0.09));
          } else {
            setVadDb(-19);
            setVadSpeechActive(true);
            setWaveformBars(
              Array.from({ length: 20 }, (_, idx) =>
                Number((0.25 + 0.65 * Math.abs(Math.sin(step * 1.3 + idx * 0.55))).toFixed(2))
              )
            );
          }
        }, step * stepDelay);
        simTimersRef.current.push(timerId);
      }

      const procTimer = window.setTimeout(() => {
        setOverlayState('processing');
        setWaveformBars(Array(20).fill(0.12));
        setVadSpeechActive(false);
        setStatusNote('Running VAD + cleanup pipeline...');
      }, (chunkSteps + 1) * stepDelay);
      simTimersRef.current.push(procTimer);

      const doneTimer = window.setTimeout(() => {
        playChime('stop');
        const cleanup = runCleanupPipeline({
          rawText: fixture.rawTranscript,
          style: activeStyle,
          toggles: settings.cleanup,
          dictionary,
          snippets,
          isSilenceOrNoise: fixture.isSilenceOrNoise,
          noSpeechProb: fixture.isSilenceOrNoise ? 0.92 : 0.08,
        });

        onResult({
          rawText: fixture.rawTranscript,
          cleanup,
          durationMs: fixture.durationMs,
          language: fixture.language,
          style: activeStyle,
          appName: activeAppName,
        });

        if (fixture.isSilenceOrNoise) {
          setOverlayState('idle');
          setPartialText('');
          setStatusNote('Silence suppressed (0 hallucinations)');
        } else {
          setOverlayState('done');
          setPartialText(cleanup.finalText);
          setStatusNote(`Inserted in ${cleanup.latencyMs.toFixed(2)} ms`);
          const resetTimer = window.setTimeout(() => setOverlayState('idle'), 1500);
          simTimersRef.current.push(resetTimer);
        }
      }, (chunkSteps + 2) * stepDelay);
      simTimersRef.current.push(doneTimer);
    },
    [
      activeAppName,
      activeStyle,
      clearSimTimers,
      dictionary,
      onResult,
      playChime,
      settings.cleanup,
      snippets,
      stopMediaLoop,
    ]
  );

  useEffect(() => {
    return () => {
      clearSimTimers();
      stopMediaLoop();
    };
  }, [clearSimTimers, stopMediaLoop]);

  return {
    overlayState,
    partialText,
    statusNote,
    isHandsFree,
    micPermission,
    audioDevices,
    selectedDeviceId,
    setSelectedDeviceId,
    waveformBars,
    vadDb,
    vadSpeechActive,
    startRecording,
    stopAndProcess,
    cancelRecording,
    runFixtureSimulation,
    refreshAudioDevices,
  };
}
