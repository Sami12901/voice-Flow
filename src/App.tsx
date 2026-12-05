import { useCallback, useEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { DictationStudio } from './components/DictationStudio';
import { DictionarySnippetsView } from './components/DictionarySnippetsView';
import { FloatingOverlayPill } from './components/FloatingOverlayPill';
import { HistoryView } from './components/HistoryView';
import { ModelsDiagnosticsView } from './components/ModelsDiagnosticsView';
import { OnboardingWizard } from './components/OnboardingWizard';
import { StylesProfilesView } from './components/StylesProfilesView';
import { applyVoiceCommandToSelection, type CleanupResult } from './core/cleanup';
import {
  DEFAULT_APP_PROFILES,
  DEFAULT_DICTIONARY,
  DEFAULT_MODELS,
  DEFAULT_SETTINGS,
  DEFAULT_SNIPPETS,
} from './core/fixtures';
import type {
  AppProfile,
  DictationStyle,
  DictionaryEntry,
  HistoryEntry,
  HistoryRetention,
  LanguageMode,
  ModelSpec,
  SettingsConfig,
  SnippetEntry,
  SystemDiagnostics,
} from './core/types';
import { useDictationEngine, type DictationOutputEvent } from './hooks/useDictationEngine';

type NavTab = 'studio' | 'history' | 'dictionary' | 'styles' | 'models';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('studio');
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<SettingsConfig>(DEFAULT_SETTINGS);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [dictionary, setDictionary] = useState<DictionaryEntry[]>(DEFAULT_DICTIONARY);
  const [snippets, setSnippets] = useState<SnippetEntry[]>(DEFAULT_SNIPPETS);
  const [appProfiles, setAppProfiles] = useState<AppProfile[]>(DEFAULT_APP_PROFILES);
  const [models, setModels] = useState<ModelSpec[]>(DEFAULT_MODELS);
  const [diagnostics, setDiagnostics] = useState<SystemDiagnostics | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);

  const [selectedAppId, setSelectedAppId] = useState<string>(DEFAULT_APP_PROFILES[0].id);
  const [activeStyle, setActiveStyle] = useState<DictationStyle>(DEFAULT_APP_PROFILES[0].style);
  const [editorText, setEditorText] = useState('');
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [lastCleanup, setLastCleanup] = useState<CleanupResult | null>(null);

  const pttHeldRef = useRef(false);
  const lastTapTimeRef = useRef(0);

  // Sync Tailwind dark class with settings.theme
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  const loadDiagnostics = useCallback(async () => {
    try {
      const res = await fetch('/api/system-check');
      if (res.ok) {
        const data = (await res.json()) as SystemDiagnostics;
        setDiagnostics(data);
      }
    } catch {
      // ignore offline probe error
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    async function bootstrap() {
      try {
        const [bootRes, sysRes] = await Promise.all([
          fetch('/api/bootstrap'),
          fetch('/api/system-check'),
        ]);
        if (bootRes.ok) {
          const data = (await bootRes.json()) as {
            settings: SettingsConfig;
            history: HistoryEntry[];
            dictionary: DictionaryEntry[];
            snippets: SnippetEntry[];
            appProfiles: AppProfile[];
            models: ModelSpec[];
          };
          setSettings(data.settings);
          setHistory(data.history);
          setDictionary(data.dictionary);
          setSnippets(data.snippets);
          setAppProfiles(data.appProfiles);
          setModels(data.models);
          if (data.appProfiles.length > 0) {
            setSelectedAppId(data.appProfiles[0].id);
            setActiveStyle(data.appProfiles[0].style);
          }
          if (!autostart && !data.settings.onboardingCompleted) {
            setWizardOpen(true);
          }
        }
        if (sysRes.ok) {
          setDiagnostics((await sysRes.json()) as SystemDiagnostics);
        }
      } catch {
        // Standalone Tauri desktop fallback using localStorage
        try {
          const savedSettings = localStorage.getItem('vf_local_settings');
          if (savedSettings) setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(savedSettings) });
          const savedHistory = localStorage.getItem('vf_local_history');
          if (savedHistory) setHistory(JSON.parse(savedHistory));
        } catch {
          // keep defaults
        }
      } finally {
        setLoading(false);
      }
    }
    void bootstrap();
  }, []);

  const persistSettings = useCallback(async (next: SettingsConfig) => {
    setSettings(next);
    try {
      localStorage.setItem('vf_local_settings', JSON.stringify(next));
    } catch {
      // ignore
    }
    try {
      await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
    } catch {
      // ignore transient error
    }
  }, []);

  const handleSelectApp = (id: string) => {
    setSelectedAppId(id);
    const profile = appProfiles.find((p) => p.id === id);
    if (profile) {
      setActiveStyle(profile.style);
    }
  };

  const activeProfile = appProfiles.find((p) => p.id === selectedAppId) ?? appProfiles[0];
  const activeModel = models.find((m) => m.family === 'whisper.cpp' && m.active) ?? models[0];

  const handleDictationResult = useCallback(
    async (event: DictationOutputEvent) => {
      setLastCleanup(event.cleanup);
      let inserted = event.cleanup.finalText;
      if (!inserted) return;

      // Apply optional offline translation target preview when requested
      if (settings.translationTarget === 'bn') {
        inserted = applyVoiceCommandToSelection(inserted, 'translate to bengali').output;
      }

      setUndoStack((prev) => [...prev.slice(-15), editorText]);
      setEditorText((prev) => (prev.trim() ? `${prev.trimEnd()}\n${inserted}` : inserted));

      const words = inserted.trim().split(/\s+/).filter(Boolean).length;
      const wpm = Math.max(
        40,
        Math.round((words / Math.max(event.durationMs, 500)) * 60000)
      );

      const newEntry: HistoryEntry = {
        id: `hist-${Date.now()}`,
        ts: Date.now(),
        appName: event.appName,
        style: event.style,
        language: event.language,
        modelId: activeModel?.id ?? 'ggml-base-q5_1',
        rawText: event.rawText,
        finalText: inserted,
        durationMs: event.durationMs,
        wordCount: words,
        wpm,
        cleanupLatencyMs: event.cleanup.latencyMs,
      };

      if (settings.historyRetention !== 'off') {
        setHistory((prev) => {
          const updated = [newEntry, ...prev];
          try {
            localStorage.setItem('vf_local_history', JSON.stringify(updated.slice(0, 250)));
          } catch {
            // ignore
          }
          return updated;
        });
        try {
          await fetch('/api/history', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newEntry),
          });
        } catch {
          // ignore
        }
      }

      // If running inside native Windows Tauri desktop shell, insert into focused Windows app
      const tauriInternals = (
        window as unknown as {
          __TAURI_INTERNALS__?: { invoke?: (cmd: string, args: Record<string, unknown>) => Promise<unknown> };
        }
      ).__TAURI_INTERNALS__;
      if (tauriInternals?.invoke) {
        try {
          await tauriInternals.invoke('insert_text_to_active_window', {
            text: inserted,
            method: activeProfile?.insertionMethod ?? settings.insertionMethod,
          });
        } catch {
          // ignore if target window is elevated
        }
      }
    },
    [
      activeModel?.id,
      activeProfile?.insertionMethod,
      editorText,
      settings.historyRetention,
      settings.insertionMethod,
      settings.translationTarget,
    ]
  );

  const engine = useDictationEngine({
    settings,
    dictionary,
    snippets,
    activeAppName: activeProfile?.appName ?? 'Practice Pad',
    activeStyle,
    onResult: handleDictationResult,
  });

  // Global keyboard hotkey listener (Ctrl+Space hold-to-talk, double-tap hands-free, Esc cancel)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        pttHeldRef.current = false;
        engine.cancelRecording();
        return;
      }

      const isCtrlSpace = e.ctrlKey && e.code === 'Space' && !e.shiftKey;
      const isAltV = e.altKey && e.key.toLowerCase() === 'v';
      if ((isCtrlSpace || isAltV) && !e.repeat) {
        e.preventDefault();
        if (engine.isHandsFree) {
          engine.stopAndProcess();
          return;
        }
        const now = Date.now();
        if (now - lastTapTimeRef.current <= settings.handsFreeDoubleTapMs) {
          lastTapTimeRef.current = 0;
          void engine.startRecording(true);
          return;
        }
        lastTapTimeRef.current = now;
        pttHeldRef.current = true;
        void engine.startRecording(false);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (!pttHeldRef.current) return;
      if (e.code === 'Space' || e.key === 'Control' || e.key === 'Alt' || e.key.toLowerCase() === 'v') {
        pttHeldRef.current = false;
        if (!engine.isHandsFree) {
          engine.stopAndProcess();
        }
      }
    };

    const onBlur = () => {
      // Stuck-modifier watchdog on window focus loss
      if (pttHeldRef.current) {
        pttHeldRef.current = false;
        if (!engine.isHandsFree) {
          engine.stopAndProcess();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [engine, settings.handsFreeDoubleTapMs]);

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setEditorText(prev);
  };

  const handleCommandApplied = (newText: string) => {
    setUndoStack((prev) => [...prev.slice(-15), editorText]);
    setEditorText(newText);
  };

  const handleChangeRetention = (retention: HistoryRetention) => {
    const next = { ...settings, historyRetention: retention };
    if (retention === 'off') {
      setHistory([]);
    } else if (retention === '7d') {
      const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
      setHistory((prev) => prev.filter((h) => h.ts >= cutoff));
    }
    void persistSettings(next);
  };

  const handleDeleteHistory = async (id: string) => {
    setHistory((prev) => prev.filter((h) => h.id !== id));
    await fetch(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
  };

  const handleAddDictionary = async (entry: DictionaryEntry) => {
    setDictionary((prev) => [entry, ...prev]);
    await fetch('/api/dictionary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
  };

  const handleDeleteDictionary = async (id: string) => {
    setDictionary((prev) => prev.filter((d) => d.id !== id));
    await fetch(`/api/dictionary/${encodeURIComponent(id)}`, { method: 'DELETE' });
  };

  const handleAddSnippet = async (entry: SnippetEntry) => {
    setSnippets((prev) => [...prev, entry]);
    await fetch('/api/snippets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
  };

  const handleDeleteSnippet = async (id: string) => {
    setSnippets((prev) => prev.filter((s) => s.id !== id));
    await fetch(`/api/snippets/${encodeURIComponent(id)}`, { method: 'DELETE' });
  };

  const handleUpdateAppProfile = async (
    id: string,
    patch: Pick<AppProfile, 'style' | 'insertionMethod'>
  ) => {
    setAppProfiles((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch } : p))
    );
    if (id === selectedAppId) {
      setActiveStyle(patch.style);
    }
    await fetch(`/api/app-profiles/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  };

  const handleDownloadModel = async (id: string) => {
    const res = await fetch(`/api/models/${encodeURIComponent(id)}/download`, {
      method: 'POST',
    });
    if (res.ok) {
      const data = (await res.json()) as { models: ModelSpec[] };
      setModels(data.models);
    }
  };

  const handleActivateModel = async (id: string) => {
    const res = await fetch(`/api/models/${encodeURIComponent(id)}/activate`, {
      method: 'POST',
    });
    if (res.ok) {
      const data = (await res.json()) as { models: ModelSpec[] };
      setModels(data.models);
    }
  };

  const handleWipeAll = async () => {
    setHistory([]);
    setDictionary([]);
    setSnippets([]);
    setEditorText('');
    setLastCleanup(null);
    await fetch('/api/privacy/wipe', { method: 'POST' });
  };

  const isOverlayOnly =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('overlay') === '1';

  const navItems: { id: NavTab; label: string }[] = [
    { id: 'studio', label: 'Studio' },
    { id: 'history', label: 'History' },
    { id: 'dictionary', label: 'Dictionary' },
    { id: 'styles', label: 'Styles' },
    { id: 'models', label: 'Models & Setup' },
  ];

  if (isOverlayOnly) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-transparent p-2">
        <FloatingOverlayPill
          state={engine.overlayState}
          partialText={engine.partialText}
          waveformBars={engine.waveformBars}
          isHandsFree={engine.isHandsFree}
          position={settings.overlayPosition}
          scale={settings.overlayScale}
          activeStyleLabel={activeStyle.replace('_', ' ')}
          onStopHandsFree={engine.stopAndProcess}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 pb-24">
      {/* Three-Zone Top Bar */}
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-3.5">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#studio"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('studio');
            }}
            className="inline-flex items-center gap-2.5 text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 font-display"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="text-teal-600 dark:text-teal-400"
            >
              <rect x="3" y="9" width="2.5" height="6" rx="1.25" fill="currentColor" />
              <rect x="8" y="5" width="2.5" height="14" rx="1.25" fill="currentColor" />
              <rect x="13" y="3" width="2.5" height="18" rx="1.25" fill="currentColor" />
              <rect x="18" y="7" width="2.5" height="10" rx="1.25" fill="currentColor" />
            </svg>
            VoiceFlow Local
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav aria-label="Primary workspace navigation" className="flex items-center gap-6 overflow-x-auto">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={activeTab === item.id ? 'page' : undefined}
                className={`border-b-2 py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === item.id
                    ? 'border-teal-600 text-slate-900 dark:border-teal-400 dark:text-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Theme Toggle + Setup Wizard CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              aria-label={settings.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={() =>
                void persistSettings({
                  ...settings,
                  theme: settings.theme === 'dark' ? 'light' : 'dark',
                })
              }
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {settings.theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setWizardOpen(true)}
              className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap shrink-0"
            >
              Setup Wizard
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1280px] px-6 py-6">
        {loading ? (
          <div className="space-y-4">
            <div className="h-24 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-80 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
          </div>
        ) : (
          <>
            {activeTab === 'studio' ? (
              <DictationStudio
                settings={settings}
                appProfiles={appProfiles}
                selectedAppId={selectedAppId}
                onSelectApp={handleSelectApp}
                activeStyle={activeStyle}
                onChangeStyle={setActiveStyle}
                onChangeLanguage={(lang: LanguageMode) =>
                  void persistSettings({ ...settings, activeLanguage: lang })
                }
                onChangeTranslation={(target) =>
                  void persistSettings({ ...settings, translationTarget: target })
                }
                editorText={editorText}
                onChangeEditorText={setEditorText}
                canUndo={undoStack.length > 0}
                onUndo={handleUndo}
                onCommandApplied={handleCommandApplied}
                overlayState={engine.overlayState}
                statusNote={engine.statusNote}
                isHandsFree={engine.isHandsFree}
                vadDb={engine.vadDb}
                vadSpeechActive={engine.vadSpeechActive}
                waveformBars={engine.waveformBars}
                audioDevices={engine.audioDevices}
                selectedDeviceId={engine.selectedDeviceId}
                onSelectDevice={engine.setSelectedDeviceId}
                onStartHold={() => void engine.startRecording(false)}
                onStopHold={engine.stopAndProcess}
                onToggleHandsFree={() => {
                  if (engine.isHandsFree) {
                    engine.stopAndProcess();
                  } else {
                    void engine.startRecording(true);
                  }
                }}
                onCancelRecording={engine.cancelRecording}
                onRunFixture={engine.runFixtureSimulation}
                lastCleanup={lastCleanup}
                history={history}
              />
            ) : null}

            {activeTab === 'history' ? (
              <HistoryView
                history={history}
                retention={settings.historyRetention}
                encryptHistory={settings.encryptHistory}
                onChangeRetention={handleChangeRetention}
                onToggleEncrypt={(encrypt) =>
                  void persistSettings({ ...settings, encryptHistory: encrypt })
                }
                onDeleteEntry={(id) => void handleDeleteHistory(id)}
                onReinsert={(text) => {
                  setUndoStack((prev) => [...prev.slice(-15), editorText]);
                  setEditorText((prev) => (prev.trim() ? `${prev.trimEnd()}\n${text}` : text));
                  setActiveTab('studio');
                }}
                onWipeAll={() => void handleWipeAll()}
              />
            ) : null}

            {activeTab === 'dictionary' ? (
              <DictionarySnippetsView
                dictionary={dictionary}
                snippets={snippets}
                onAddDictionary={(e) => void handleAddDictionary(e)}
                onDeleteDictionary={(id) => void handleDeleteDictionary(id)}
                onAddSnippet={(e) => void handleAddSnippet(e)}
                onDeleteSnippet={(id) => void handleDeleteSnippet(id)}
              />
            ) : null}

            {activeTab === 'styles' ? (
              <StylesProfilesView
                settings={settings}
                appProfiles={appProfiles}
                onUpdateSettings={(next) => void persistSettings(next)}
                onUpdateAppProfile={(id, patch) => void handleUpdateAppProfile(id, patch)}
              />
            ) : null}

            {activeTab === 'models' ? (
              <ModelsDiagnosticsView
                diagnostics={diagnostics}
                models={models}
                settings={settings}
                dictionary={dictionary}
                snippets={snippets}
                onRefreshDiagnostics={() => void loadDiagnostics()}
                onDownloadModel={(id) => void handleDownloadModel(id)}
                onActivateModel={(id) => void handleActivateModel(id)}
                onUpdateSettings={(next) => void persistSettings(next)}
              />
            ) : null}
          </>
        )}
      </main>

      {/* Non-Focus-Stealing Floating Overlay Pill */}
      <FloatingOverlayPill
        state={engine.overlayState}
        partialText={engine.partialText}
        waveformBars={engine.waveformBars}
        isHandsFree={engine.isHandsFree}
        position={settings.overlayPosition}
        scale={settings.overlayScale}
        activeStyleLabel={activeStyle.replace('_', ' ')}
        onStopHandsFree={engine.stopAndProcess}
      />

      {/* Onboarding Wizard */}
      <OnboardingWizard
        open={wizardOpen}
        settings={settings}
        diagnostics={diagnostics}
        onUpdateSettings={(next) => void persistSettings(next)}
        onComplete={() => {
          setWizardOpen(false);
          void persistSettings({ ...settings, onboardingCompleted: true });
        }}
      />
    </div>
  );
}
