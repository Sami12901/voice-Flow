import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { buildInitialPrompt } from '../core/cleanup';
import type { DictionaryEntry, SnippetEntry } from '../core/types';

interface DictionarySnippetsViewProps {
  dictionary: DictionaryEntry[];
  snippets: SnippetEntry[];
  onAddDictionary: (entry: DictionaryEntry) => void;
  onDeleteDictionary: (id: string) => void;
  onAddSnippet: (entry: SnippetEntry) => void;
  onDeleteSnippet: (id: string) => void;
}

export function DictionarySnippetsView({
  dictionary,
  snippets,
  onAddDictionary,
  onDeleteDictionary,
  onAddSnippet,
  onDeleteSnippet,
}: DictionarySnippetsViewProps) {
  const [term, setTerm] = useState('');
  const [replacement, setReplacement] = useState('');
  const [category, setCategory] = useState<DictionaryEntry['category']>('jargon');
  const [dictError, setDictError] = useState<string | null>(null);

  const [trigger, setTrigger] = useState('');
  const [expansion, setExpansion] = useState('');
  const [snipError, setSnipError] = useState<string | null>(null);

  const initialPromptPreview = buildInitialPrompt(dictionary);

  const handleAddDict = (e: React.FormEvent) => {
    e.preventDefault();
    if (!term.trim() || !replacement.trim()) {
      setDictError('Enter both a spoken phrase and its canonical replacement.');
      return;
    }
    setDictError(null);
    onAddDictionary({
      id: `dict-${Date.now()}`,
      term: term.trim(),
      replacement: replacement.trim(),
      weight: 0.9,
      category,
    });
    setTerm('');
    setReplacement('');
  };

  const handleAddSnip = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trigger.trim() || !expansion.trim()) {
      setSnipError('Enter both a trigger phrase and the expanded text.');
      return;
    }
    setSnipError(null);
    onAddSnippet({
      id: `snip-${Date.now()}`,
      trigger: trigger.trim(),
      expansion: expansion.trim(),
      usageCount: 0,
    });
    setTrigger('');
    setExpansion('');
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
      {/* Personal Dictionary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Personal Dictionary
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Custom names, acronyms, and technical terms injected into Whisper initial_prompt and cleanup normalization.
          </p>
        </div>

        <form onSubmit={handleAddDict} className="space-y-3 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="dict-term"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Spoken Phrase
              </label>
              <input
                id="dict-term"
                type="text"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder="e.g. tauri"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="dict-replacement"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Canonical Spelling
              </label>
              <input
                id="dict-replacement"
                type="text"
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                placeholder="e.g. Tauri 2.0"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="dict-category"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Category
              </label>
              <select
                id="dict-category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as DictionaryEntry['category'])
                }
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="jargon">Technical</option>
                <option value="name">Name</option>
                <option value="acronym">Acronym</option>
                <option value="bengali">Bengali / Mixed</option>
              </select>
            </div>
          </div>

          {dictError ? <p className="text-xs text-rose-600 dark:text-rose-400">{dictError}</p> : null}

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Dictionary Term
          </button>
        </form>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {dictionary.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between gap-3 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  {entry.term} → <span className="text-teal-700 dark:text-teal-400">{entry.replacement}</span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {entry.category} · Weight {entry.weight.toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Delete dictionary term ${entry.replacement}`}
                onClick={() => onDeleteDictionary(entry.id)}
                className="rounded-md p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <div className="rounded-lg bg-slate-50 p-3.5 text-xs text-slate-600 dark:bg-slate-950 dark:text-slate-400">
          <p className="font-medium text-slate-700 dark:text-slate-300">
            Generated Whisper initial_prompt bias
          </p>
          <p className="mt-1 font-mono">{initialPromptPreview || 'No vocabulary terms configured.'}</p>
        </div>
      </section>

      {/* Snippets */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Voice Snippets
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Speak any trigger phrase to expand full addresses, signatures, or templates instantly.
          </p>
        </div>

        <form onSubmit={handleAddSnip} className="space-y-3 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div>
            <label
              htmlFor="snippet-trigger"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Trigger Phrase
            </label>
            <input
              id="snippet-trigger"
              type="text"
              value={trigger}
              onChange={(e) => setTrigger(e.target.value)}
              placeholder="e.g. my calendar link"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="snippet-expansion"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Expanded Output
            </label>
            <textarea
              id="snippet-expansion"
              rows={2}
              value={expansion}
              onChange={(e) => setExpansion(e.target.value)}
              placeholder="e.g. https://cal.example.com/sami/30min"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {snipError ? <p className="text-xs text-rose-600 dark:text-rose-400">{snipError}</p> : null}

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Save Snippet
          </button>
        </form>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {snippets.map((s) => (
            <div
              key={s.id}
              className="flex items-start justify-between gap-3 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  &ldquo;{s.trigger}&rdquo;
                </p>
                <p className="mt-0.5 whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">
                  {s.expansion}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Delete snippet ${s.trigger}`}
                onClick={() => onDeleteSnippet(s.id)}
                className="rounded-md p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
