import { useState } from 'react';
import { CheckCircle2, Cpu, Download, Play, RefreshCw, XCircle } from 'lucide-react';
import { runCleanupPipeline } from '../core/cleanup';
import { GOLDEN_FIXTURES } from '../core/fixtures';
import { computeWer, type WerReport } from '../core/wer';
import type {
  DictionaryEntry,
  ModelSpec,
  SettingsConfig,
  SnippetEntry,
  SystemDiagnostics,
} from '../core/types';

interface ModelsDiagnosticsViewProps {
  diagnostics: SystemDiagnostics | null;
  models: ModelSpec[];
  settings: SettingsConfig;
  dictionary: DictionaryEntry[];
  snippets: SnippetEntry[];
  onRefreshDiagnostics: () => void;
  onDownloadModel: (id: string) => void;
  onActivateModel: (id: string) => void;
  onUpdateSettings: (next: SettingsConfig) => void;
}

interface BenchmarkRow {
  id: string;
  title: string;
  language: string;
  wer: WerReport;
  latencyMs: number;
  passed: boolean;
}

export function ModelsDiagnosticsView({
  diagnostics,
  models,
  settings,
  dictionary,
  snippets,
  onRefreshDiagnostics,
  onDownloadModel,
  onActivateModel,
  onUpdateSettings,
}: ModelsDiagnosticsViewProps) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadPct, setDownloadPct] = useState<number>(0);
  const [benchmarkRows, setBenchmarkRows] = useState<BenchmarkRow[] | null>(null);

  const triggerDownload = (id: string) => {
    setDownloadingId(id);
    setDownloadPct(15);
    const step1 = window.setTimeout(() => setDownloadPct(58), 180);
    const step2 = window.setTimeout(() => setDownloadPct(92), 360);
    const step3 = window.setTimeout(() => {
      setDownloadPct(100);
      onDownloadModel(id);
      setDownloadingId(null);
      setDownloadPct(0);
    }, 520);
    return () => {
      window.clearTimeout(step1);
      window.clearTimeout(step2);
      window.clearTimeout(step3);
    };
  };

  const runWerBenchmark = () => {
    const rows: BenchmarkRow[] = GOLDEN_FIXTURES.map((fixture) => {
      const cleanup = runCleanupPipeline({
        rawText: fixture.rawTranscript,
        style: 'professional',
        toggles: settings.cleanup,
        dictionary,
        snippets,
        isSilenceOrNoise: fixture.isSilenceOrNoise,
        noSpeechProb: fixture.isSilenceOrNoise ? 0.92 : 0.08,
      });
      const wer = computeWer(fixture.expectedClean, cleanup.finalText);
      const passed = fixture.isSilenceOrNoise
        ? cleanup.finalText === ''
        : wer.werPercent <= 8;
      return {
        id: fixture.id,
        title: fixture.title,
        language: fixture.language,
        wer,
        latencyMs: cleanup.latencyMs,
        passed,
      };
    });
    setBenchmarkRows(rows);
  };

  const [copiedCmd, setCopiedCmd] = useState(false);
  const [downloadingKit, setDownloadingKit] = useState(false);
  const [kitError, setKitError] = useState<string | null>(null);

  const downloadWindowsKit = async () => {
    setDownloadingKit(true);
    setKitError(null);
    try {
      const endpoints = ['/api/export-windows-kit', '/voiceflow-local-windows-kit.zip'];
      let validBuffer: ArrayBuffer | null = null;

      for (const url of endpoints) {
        try {
          const res = await fetch(url, { credentials: 'include' });
          if (!res.ok) continue;
          const buf = await res.arrayBuffer();
          const bytes = new Uint8Array(buf);
          // Verify ZIP local file header magic bytes ('PK\x03\x04')
          if (bytes.length > 22 && bytes[0] === 0x50 && bytes[1] === 0x4b) {
            validBuffer = buf;
            break;
          }
        } catch {
          // try fallback endpoint
        }
      }

      if (!validBuffer) {
        setKitError('Could not retrieve a valid ZIP archive from the server.');
        return;
      }

      const blob = new Blob([validBuffer], { type: 'application/zip' });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = 'voiceflow-local-windows-kit.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
    } finally {
      setDownloadingKit(false);
    }
  };

  const copyBuildCommand = async () => {
    try {
      await navigator.clipboard.writeText(
        'powershell -ExecutionPolicy Bypass -File .\\scripts\\build-windows.ps1'
      );
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-8">
      {/* Windows & Mobile GitHub Release Kit */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              GitHub Release Kit — Windows (.exe / .msi) & Android (.apk)
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Ready for GitHub <span className="font-mono">v1.0.0</span> release: pushing to{' '}
              <span className="font-mono">main</span> or tagging <span className="font-mono">v1.0.0</span> automatically runs{' '}
              <span className="font-mono">.github/workflows/build-release.yml</span> to compile and publish a GitHub Release with the native Windows installers (<span className="font-mono">.exe</span> &{' '}
              <span className="font-mono">.msi</span>) and Android app (<span className="font-mono">.apk</span>).
            </p>
            {kitError ? (
              <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                {kitError}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void downloadWindowsKit()}
              disabled={downloadingKit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {downloadingKit ? 'Packaging ZIP...' : 'Download GitHub Kit (.zip)'}
            </button>

            <button
              type="button"
              onClick={() => void copyBuildCommand()}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              {copiedCmd ? 'Copied PowerShell Command' : 'Copy Windows Build Cmd'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 text-xs dark:border-slate-800 md:grid-cols-3">
          <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950">
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              01. GitHub Auto-Build (Windows + Android)
            </p>
            <p className="mt-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
              .github/workflows/build-release.yml
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950">
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              02. Local Windows .exe / .msi
            </p>
            <p className="mt-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
              .\scripts\build-windows.ps1
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950">
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              03. Android Mobile Config & PWA
            </p>
            <p className="mt-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
              capacitor.config.json · public/manifest.webmanifest
            </p>
          </div>
        </div>
      </section>

      {/* Step 0: Environment & Hardware Diagnostics */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Step 0 — Host Hardware & Build Environment Audit
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Live server hardware probe and Windows Tauri desktop build readiness checklist.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshDiagnostics}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Re-scan Machine
          </button>
        </div>

        {diagnostics ? (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-lg bg-slate-50 p-3.5 dark:bg-slate-950">
                <p className="text-xs text-slate-500 dark:text-slate-400">CPU</p>
                <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                  {diagnostics.cpuCores} Cores · {diagnostics.arch}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {diagnostics.cpuModel}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3.5 dark:bg-slate-950">
                <p className="text-xs text-slate-500 dark:text-slate-400">System RAM</p>
                <p className="mt-1 font-mono text-sm font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                  {diagnostics.totalRamGb} GB Total
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {diagnostics.freeRamGb} GB Free
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3.5 dark:bg-slate-950">
                <p className="text-xs text-slate-500 dark:text-slate-400">GPU Acceleration</p>
                <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                  {diagnostics.gpuName ?? 'CPU-Only Mode'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {diagnostics.vramGb ? `${diagnostics.vramGb} GB VRAM` : 'No CUDA/Vulkan device'}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3.5 dark:bg-slate-950">
                <p className="text-xs text-slate-500 dark:text-slate-400">Recommended Tier</p>
                <p className="mt-1 text-sm font-semibold uppercase text-teal-700 dark:text-teal-400">
                  {diagnostics.recommendedTier} Tier
                </p>
                <p className="truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                  {diagnostics.recommendedModelId}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2 pr-4 font-medium">Dependency</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 pr-4 font-medium">Detected Version</th>
                    <th className="py-2 pr-4 font-medium">Role</th>
                    <th className="py-2 font-medium">Install / Target Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {diagnostics.tools.map((tool) => (
                    <tr key={tool.name}>
                      <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {tool.name}
                      </td>
                      <td className="py-2.5 pr-4 whitespace-nowrap">
                        {tool.installed ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Present
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Missing
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-slate-600 dark:text-slate-300">
                        {tool.version ?? '—'}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">
                        {tool.requiredFor}
                      </td>
                      <td className="py-2.5 font-mono text-slate-500 dark:text-slate-400">
                        {tool.installCommand}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-500">Scanning local machine...</p>
        )}
      </section>

      {/* Local Model Manager */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Offline Model Cache & Memory Policy
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Cached in %APPDATA%/VoiceFlowLocal/models · SHA256 verified before load
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="idle-unload" className="text-slate-600 dark:text-slate-300">
              Idle Unload:
            </label>
            <select
              id="idle-unload"
              value={settings.modelIdleUnloadMinutes}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  modelIdleUnloadMinutes: Number(e.target.value),
                })
              }
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value={5}>5 minutes</option>
              <option value={10}>10 minutes</option>
              <option value={30}>30 minutes</option>
              <option value={0}>Keep warm always</option>
            </select>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {models.map((m) => (
            <div
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-4 py-4"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Cpu className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {m.name}
                  </span>
                  {m.active ? (
                    <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                      · Active
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {m.family} · {m.sizeMb} MB disk · ~{m.ramMb} MB RAM · {m.englishQuality} · Bengali: {m.bengaliQuality}
                </p>
                <p className="truncate font-mono text-[11px] text-slate-400 dark:text-slate-500">
                  SHA256: {m.sha256}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {downloadingId === m.id ? (
                  <span className="font-mono text-xs text-teal-700 dark:text-teal-400 tabular-nums">
                    Downloading {downloadPct}%...
                  </span>
                ) : !m.downloaded ? (
                  <button
                    type="button"
                    onClick={() => triggerDownload(m.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Fetch & Verify
                  </button>
                ) : m.active ? (
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                    Loaded in Pool
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onActivateModel(m.id)}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
                  >
                    Set Active
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Live WER & Latency Benchmark */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              WER & Cleanup Latency Benchmark
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Runs golden English, Bengali, Mixed, Self-Correction, and Silence fixtures against the active pipeline.
            </p>
          </div>
          <button
            type="button"
            onClick={runWerBenchmark}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Run Golden Suite
          </button>
        </div>

        {benchmarkRows ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-4 font-medium">Fixture</th>
                  <th className="py-2 pr-4 font-medium">Lang</th>
                  <th className="py-2 pr-4 font-medium text-right">WER</th>
                  <th className="py-2 pr-4 font-medium text-right">Edits (S/D/I)</th>
                  <th className="py-2 pr-4 font-medium text-right">Latency</th>
                  <th className="py-2 font-medium text-right">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {benchmarkRows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">
                      {r.title}
                    </td>
                    <td className="py-2.5 pr-4 uppercase text-slate-500 dark:text-slate-400">
                      {r.language}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {r.wer.werPercent.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {r.wer.substitutions}/{r.wer.deletions}/{r.wer.insertions}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {r.latencyMs.toFixed(2)} ms
                    </td>
                    <td className="py-2.5 text-right font-medium">
                      <span
                        className={
                          r.passed
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        {r.passed ? 'Pass' : 'Regression'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
}
