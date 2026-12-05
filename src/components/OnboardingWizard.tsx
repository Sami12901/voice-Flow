import { useState } from 'react';
import { CheckCircle2, Mic, X } from 'lucide-react';
import type { SettingsConfig, SystemDiagnostics } from '../core/types';

interface OnboardingWizardProps {
  open: boolean;
  settings: SettingsConfig;
  diagnostics: SystemDiagnostics | null;
  onUpdateSettings: (next: SettingsConfig) => void;
  onComplete: () => void;
}

export function OnboardingWizard({
  open,
  settings,
  diagnostics,
  onUpdateSettings,
  onComplete,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [micTested, setMicTested] = useState(false);
  const [micStatus, setMicStatus] = useState<string>('Ready to verify browser audio input');

  if (!open) return null;

  const testMicrophone = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicStatus('Audio capture API unavailable here — fixture simulator stays ready.');
      setMicTested(true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of stream.getTracks()) track.stop();
      setMicStatus('Microphone stream verified locally (no audio recorded).');
      setMicTested(true);
    } catch {
      setMicStatus('Microphone permission denied or no hardware mic — offline fixtures stay ready.');
      setMicTested(true);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              Step {step} of 3 · Offline Setup
            </p>
            <h2
              id="onboarding-title"
              className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100"
            >
              Configure VoiceFlow Local
            </h2>
          </div>
          <button
            type="button"
            aria-label="Skip setup wizard"
            onClick={onComplete}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {step === 1 ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              VoiceFlow Local processes audio on-device with zero telemetry. Let&apos;s verify your audio input or offline fallback.
            </p>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Audio Input Check
                </span>
                <button
                  type="button"
                  onClick={() => void testMicrophone()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  Test Mic
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                {micTested ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                ) : null}
                <span>{micStatus}</span>
              </p>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Choose your Push-to-Talk hotkey and default language. Double-tap the hotkey anytime for continuous hands-free dictation.
            </p>
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="wiz-hotkey"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Push-to-Talk Hotkey
                </label>
                <select
                  id="wiz-hotkey"
                  value={settings.pushToTalkHotkey}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, pushToTalkHotkey: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="Ctrl+Space">Ctrl+Space</option>
                  <option value="Ctrl+Win">Ctrl+Win (Windows Global Hook)</option>
                  <option value="Alt+V">Alt+V</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="wiz-lang"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Primary Language
                </label>
                <select
                  id="wiz-lang"
                  value={settings.activeLanguage}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      activeLanguage: e.target.value as SettingsConfig['activeLanguage'],
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="auto">Auto Detect</option>
                  <option value="en">English</option>
                  <option value="bn">Bengali (বাংলা)</option>
                  <option value="mixed">Mixed (Bangla + English)</option>
                </select>
              </div>
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Hardware check complete. Based on your machine, we recommend:
            </p>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950 space-y-1.5">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 uppercase">
                {diagnostics?.recommendedTier ?? 'low'} Hardware Tier
              </p>
              <p className="font-mono text-xs text-teal-700 dark:text-teal-400">
                Recommended Model: {diagnostics?.recommendedModelId ?? 'ggml-base-q5_1'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {diagnostics?.cpuCores ?? 4} CPU cores · {diagnostics?.totalRamGb ?? 4} GB RAM · Deterministic cleanup active
              </p>
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onComplete}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            Skip to Studio
          </button>

          <div className="flex items-center gap-2">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                Back
              </button>
            ) : null}
            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                Continue
              </button>
            ) : (
              <button
                type="button"
                onClick={onComplete}
                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-600"
              >
                Open Dictation Studio
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
