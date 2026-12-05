import { useRef, useState } from 'react';
import {
  Copy,
  Mic,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Wand2,
  Check,
} from 'lucide-react';
import { applyVoiceCommandToSelection, type CleanupResult } from '../core/cleanup';
import { GOLDEN_FIXTURES } from '../core/fixtures';
import type {
  AppProfile,
  DictationStyle,
  GoldenFixture,
  HistoryEntry,
  LanguageMode,
  OverlayState,
  SettingsConfig,
} from '../core/types';

interface DictationStudioProps {
  settings: SettingsConfig;
  appProfiles: AppProfile[];
  selectedAppId: string;
  onSelectApp: (id: string) => void;
  activeStyle: DictationStyle;
  onChangeStyle: (style: DictationStyle) => void;
  onChangeLanguage: (lang: LanguageMode) => void;
  onChangeTranslation: (target: 'none' | 'en' | 'bn') => void;
  editorText: string;
  onChangeEditorText: (val: string) => void;
  canUndo: boolean;
  onUndo: () => void;
  onCommandApplied: (newText: string, actionLabel: string) => void;
  overlayState: OverlayState;
  statusNote: string;
  isHandsFree: boolean;
  vadDb: number;
  vadSpeechActive: boolean;
  waveformBars: number[];
  audioDevices: MediaDeviceInfo[];
  selectedDeviceId: string;
  onSelectDevice: (id: string) => void;
  onStartHold: () => void;
  onStopHold: () => void;
  onToggleHandsFree: () => void;
  onCancelRecording: () => void;
  onRunFixture: (fixture: GoldenFixture) => void;
  lastCleanup: CleanupResult | null;
  history: HistoryEntry[];
}

const STYLE_LABELS: Record<DictationStyle, string> = {
  raw: 'Raw',
  casual: 'Casual',
  professional: 'Professional',
  email: 'Email',
  chat: 'Chat',
  code_comment: 'Code Comment',
};

export function DictationStudio({
  settings,
  appProfiles,
  selectedAppId,
  onSelectApp,
  activeStyle,
  onChangeStyle,
  onChangeLanguage,
  onChangeTranslation,
  editorText,
  onChangeEditorText,
  canUndo,
  onUndo,
  onCommandApplied,
  overlayState,
  statusNote,
  isHandsFree,
  vadDb,
  vadSpeechActive,
  waveformBars,
  audioDevices,
  selectedDeviceId,
  onSelectDevice,
  onStartHold,
  onStopHold,
  onToggleHandsFree,
  onCancelRecording,
  onRunFixture,
  lastCleanup,
  history,
}: DictationStudioProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [commandInput, setCommandInput] = useState('');
  const [commandFeedback, setCommandFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const totalWords = history.reduce((acc, h) => acc + h.wordCount, 0);
  const totalMinutesSaved = (totalWords / 40 - totalWords / 155).toFixed(1);
  const avgWpm =
    history.length > 0
      ? Math.round(history.reduce((acc, h) => acc + h.wpm, 0) / history.length)
      : 0;
  const avgLatency =
    history.length > 0
      ? (history.reduce((acc, h) => acc + h.cleanupLatencyMs, 0) / history.length).toFixed(2)
      : '0.00';

  const activeProfile = appProfiles.find((p) => p.id === selectedAppId) ?? appProfiles[0];

  const handleCopy = async () => {
    if (!editorText) return;
    try {
      await navigator.clipboard.writeText(editorText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors in restricted environments
    }
  };

  const executeCommandMode = (instruction: string) => {
    const trimmedCmd = instruction.trim();
    if (!trimmedCmd) return;
    const el = textareaRef.current;
    const hasSelection =
      el !== null && el.selectionStart !== el.selectionEnd;

    const targetSlice = hasSelection
      ? editorText.slice(el.selectionStart, el.selectionEnd)
      : editorText;

    if (!targetSlice.trim()) {
      setCommandFeedback('Enter or dictate text in the editor first.');
      return;
    }

    const { output, actionLabel } = applyVoiceCommandToSelection(targetSlice, trimmedCmd);
    const nextFullText = hasSelection
      ? `${editorText.slice(0, el.selectionStart)}${output}${editorText.slice(el.selectionEnd)}`
      : output;

    onCommandApplied(nextFullText, actionLabel);
    setCommandFeedback(`${actionLabel} applied${hasSelection ? ' to selection' : ''}.`);
    setCommandInput('');
  };

  return (
    <div className="space-y-5">
      {/* KPI Metrics Strip */}
      <section aria-label="Usage statistics" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Words Dictated</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {totalWords.toLocaleString()}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Across {history.length} local sessions
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Time Saved</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {Math.max(0, Number(totalMinutesSaved))} min
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Versus 40 WPM baseline typing
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Average Pace</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {avgWpm} WPM
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Speak naturally, zero cloud upload
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Cleanup Latency</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {avgLatency} ms
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Deterministic local rule engine
          </p>
        </div>
      </section>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
        {/* Left Control Rail */}
        <section
          aria-label="Dictation controls"
          className="lg:col-span-4 flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-5"
        >
          <div className="space-y-5">
            <div>
              <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Live Dictation Studio
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Hold <span className="font-mono text-xs text-slate-700 dark:text-slate-300">{settings.pushToTalkHotkey}</span> or press and hold below. Double-tap for hands-free mode.
              </p>
            </div>

            {/* Push to Talk Primary Action */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onMouseDown={onStartHold}
                  onMouseUp={onStopHold}
                  onTouchStart={onStartHold}
                  onTouchEnd={onStopHold}
                  className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 whitespace-nowrap ${
                    overlayState === 'listening'
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500'
                  }`}
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  {overlayState === 'listening' ? 'Release to Insert' : 'Hold to Dictate'}
                </button>

                <button
                  type="button"
                  onClick={onToggleHandsFree}
                  aria-pressed={isHandsFree}
                  className={`rounded-lg border px-3.5 py-3 text-sm font-medium transition-colors whitespace-nowrap ${
                    isHandsFree
                      ? 'border-teal-600 bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {isHandsFree ? 'Stop Hands-Free' : 'Hands-Free'}
                </button>
              </div>

              {overlayState === 'listening' ? (
                <button
                  type="button"
                  onClick={onCancelRecording}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancel Dictation (Esc)
                </button>
              ) : null}
            </div>

            {/* Real-time Audio / VAD Meter */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>VAD Gate · {vadSpeechActive ? 'Speech Detected' : 'Idle / Silence'}</span>
                <span className="font-mono tabular-nums">{vadDb} dBFS</span>
              </div>
              <div className="mt-2.5 flex h-7 items-end gap-1" aria-hidden="true">
                {waveformBars.map((bar, i) => (
                  <div
                    key={i}
                    className={`flex-1 rounded-sm transition-transform duration-75 ${
                      vadSpeechActive
                        ? 'bg-teal-600 dark:bg-teal-400'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    style={{
                      height: '24px',
                      transformOrigin: 'bottom',
                      transform: `scaleY(${Math.max(0.12, bar)})`,
                    }}
                  />
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{statusNote}</p>
            </div>

            {/* Context Controls */}
            <div className="space-y-3.5 pt-1">
              <div>
                <label
                  htmlFor="target-app-select"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Simulated Target App (Auto-Style)
                </label>
                <select
                  id="target-app-select"
                  value={selectedAppId}
                  onChange={(e) => onSelectApp(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {appProfiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.appName} — {STYLE_LABELS[p.style]}
                    </option>
                  ))}
                </select>
                {activeProfile ? (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {activeProfile.processName} · {activeProfile.insertionMethod.replace('_', ' ')}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="style-select"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Cleanup Style
                  </label>
                  <select
                    id="style-select"
                    value={activeStyle}
                    onChange={(e) => onChangeStyle(e.target.value as DictationStyle)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {Object.entries(STYLE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="lang-select"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Language
                  </label>
                  <select
                    id="lang-select"
                    value={settings.activeLanguage}
                    onChange={(e) => onChangeLanguage(e.target.value as LanguageMode)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="auto">Auto Detect</option>
                    <option value="en">English</option>
                    <option value="bn">Bengali (বাংলা)</option>
                    <option value="mixed">Mixed (Bangla + English)</option>
                    <option value="hi">Hindi</option>
                    <option value="ar">Arabic</option>
                    <option value="es">Spanish</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="mic-select"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Microphone
                  </label>
                  <select
                    id="mic-select"
                    value={selectedDeviceId}
                    onChange={(e) => onSelectDevice(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="default">Default Mic</option>
                    {audioDevices.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Mic ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="translate-select"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Translation
                  </label>
                  <select
                    id="translate-select"
                    value={settings.translationTarget}
                    onChange={(e) =>
                      onChangeTranslation(e.target.value as 'none' | 'en' | 'bn')
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="none">Direct (None)</option>
                    <option value="en">Bangla → English</option>
                    <option value="bn">English → Bangla</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Target Practice Canvas & Command Mode */}
        <section
          aria-label="Target editor and fixtures"
          className="lg:col-span-8 flex flex-col rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Target Text Canvas ({activeProfile?.appName ?? 'Practice Pad'})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Cleaned text inserts at your cursor · Select any text below for Command Mode
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Undo Dictation
              </button>

              <button
                type="button"
                onClick={handleCopy}
                disabled={!editorText}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {copied ? 'Copied' : 'Copy'}
              </button>

              <button
                type="button"
                onClick={() => onChangeEditorText('')}
                disabled={!editorText}
                aria-label="Clear target editor"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="practice-editor" className="sr-only">
              Target dictation text field
            </label>
            <textarea
              ref={textareaRef}
              id="practice-editor"
              rows={5}
              value={editorText}
              onChange={(e) => onChangeEditorText(e.target.value)}
              placeholder="Click here, hold Ctrl+Space (or run a Golden Fixture below), and watch cleaned text appear..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
            />
          </div>

          {/* Command Mode Bar */}
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Wand2 className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                Command Mode (Edit Selection by Voice)
              </span>
              {commandFeedback ? (
                <span className="text-xs text-teal-700 dark:text-teal-400">{commandFeedback}</span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {[
                'Make it shorter',
                'Fix grammar',
                'Make formal',
                'Bullet list',
                'Translate to Bengali',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => executeCommandMode(preset)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  {preset}
                </button>
              ))}
            </div>

            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                executeCommandMode(commandInput);
              }}
            >
              <label htmlFor="command-mode-input" className="sr-only">
                Custom edit instruction
              </label>
              <input
                id="command-mode-input"
                type="text"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder="Type or dictate an edit command (e.g. summarize, make casual)..."
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
              >
                Apply Command
              </button>
            </form>
          </div>

          {/* Golden Audio Fixtures */}
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Golden Audio Fixtures (Offline Pipeline Verification)
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Simulates real streamed speech + VAD + cleanup
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {GOLDEN_FIXTURES.map((fixture) => (
                <button
                  key={fixture.id}
                  type="button"
                  onClick={() => onRunFixture(fixture)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-teal-600 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-400 dark:hover:text-teal-300 whitespace-nowrap"
                >
                  <Play className="h-3 w-3" aria-hidden="true" />
                  {fixture.title}
                </button>
              ))}
            </div>
          </div>

          {/* Last Cleanup Diff Inspector */}
          {lastCleanup ? (
            <div
              data-testid="cleanup-diff-panel"
              className="border-t border-slate-200 pt-4 dark:border-slate-800 space-y-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                <span>
                  Pipeline stages: {lastCleanup.appliedSteps.length > 0 ? lastCleanup.appliedSteps.join(' · ') : 'none'}
                </span>
                <span className="font-mono tabular-nums">
                  Cleanup latency: {lastCleanup.latencyMs.toFixed(2)} ms
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950">
                  <p className="font-medium text-slate-500 dark:text-slate-400">Raw Transcript</p>
                  <p className="mt-1 text-slate-700 dark:text-slate-300">{lastCleanup.rawText}</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950">
                  <p className="font-medium text-slate-500 dark:text-slate-400">Cleaned Output</p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-900 dark:text-slate-100">
                    {lastCleanup.finalText || '(Suppressed — silence/noise)'}
                  </p>
                </div>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
