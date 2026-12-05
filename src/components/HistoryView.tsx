import { useMemo, useState } from 'react';
import { Copy, Download, RotateCcw, Search, Trash2, ShieldAlert, Check } from 'lucide-react';
import type { HistoryEntry, HistoryRetention, LanguageMode } from '../core/types';

interface HistoryViewProps {
  history: HistoryEntry[];
  retention: HistoryRetention;
  encryptHistory: boolean;
  onChangeRetention: (retention: HistoryRetention) => void;
  onToggleEncrypt: (encrypt: boolean) => void;
  onDeleteEntry: (id: string) => void;
  onReinsert: (text: string) => void;
  onWipeAll: () => void;
}

export function HistoryView({
  history,
  retention,
  encryptHistory,
  onChangeRetention,
  onToggleEncrypt,
  onDeleteEntry,
  onReinsert,
  onWipeAll,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [langFilter, setLangFilter] = useState<'all' | LanguageMode>('all');
  const [showRaw, setShowRaw] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    return history.filter((item) => {
      if (langFilter !== 'all' && item.language !== langFilter) return false;
      if (!q) return true;
      return (
        item.finalText.toLowerCase().includes(q) ||
        item.rawText.toLowerCase().includes(q) ||
        item.appName.toLowerCase().includes(q)
      );
    });
  }, [history, langFilter, query]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1200);
    } catch {
      // ignore
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voiceflow-history-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Local Dictation History
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Stored strictly on this machine in SQLite · Audio frames are never persisted
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="retention-select" className="sr-only">
              History retention policy
            </label>
            <select
              id="retention-select"
              value={retention}
              onChange={(e) => onChangeRetention(e.target.value as HistoryRetention)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="forever">Retention: Keep Forever</option>
              <option value="7d">Retention: 7 Days</option>
              <option value="off">Retention: Off (Do Not Save)</option>
            </select>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={encryptHistory}
              onChange={(e) => onToggleEncrypt(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-600"
            />
            DPAPI / SQLCipher At-Rest Lock
          </label>

          <button
            type="button"
            onClick={handleExportJson}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </button>

          {!confirmWipe ? (
            <button
              type="button"
              onClick={() => setConfirmWipe(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300 whitespace-nowrap"
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              Wipe All Data
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onWipeAll();
                  setConfirmWipe(false);
                }}
                className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 whitespace-nowrap"
              >
                Confirm Wipe
              </button>
              <button
                type="button"
                onClick={() => setConfirmWipe(false)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300 whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <label htmlFor="history-search" className="sr-only">
            Search dictation history
          </label>
          <input
            id="history-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search transcripts or target apps..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                ['all', 'All'],
                ['en', 'English'],
                ['bn', 'Bengali'],
                ['mixed', 'Mixed'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setLangFilter(val)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  langFilter === val
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={showRaw}
              onChange={(e) => setShowRaw(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-600"
            />
            Show Raw Whisper Transcript
          </label>
        </div>
      </div>

      {/* History List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            {retention === 'off'
              ? 'History logging is disabled for privacy.'
              : 'No matching dictation entries found.'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Dictate or run a Golden Fixture in the Studio tab to log entries locally.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {filtered.map((entry) => (
            <article key={entry.id} className="p-5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {entry.appName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.style}</span>
                  <span aria-hidden="true">·</span>
                  <span className="uppercase">{entry.language}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{entry.wpm} WPM</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{entry.cleanupLatencyMs.toFixed(2)} ms</span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={new Date(entry.ts).toISOString()}>
                    {new Date(entry.ts).toLocaleString()}
                  </time>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onReinsert(entry.finalText)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Re-insert
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(entry.id, entry.finalText)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {copiedId === entry.id ? (
                      <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3 w-3" aria-hidden="true" />
                    )}
                    {copiedId === entry.id ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete dictation from ${new Date(entry.ts).toLocaleTimeString()}`}
                    onClick={() => onDeleteEntry(entry.id)}
                    className="inline-flex items-center rounded-md border border-slate-200 p-1.5 text-slate-500 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-900 dark:text-slate-100">
                {entry.finalText}
              </p>

              {showRaw ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Raw: {entry.rawText}
                </p>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
