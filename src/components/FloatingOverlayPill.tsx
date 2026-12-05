import { CheckCircle2, Loader2, Mic, AlertCircle } from 'lucide-react';
import type { OverlayPosition, OverlayState } from '../core/types';

interface FloatingOverlayPillProps {
  state: OverlayState;
  partialText: string;
  waveformBars: number[];
  isHandsFree: boolean;
  position: OverlayPosition;
  scale: 'compact' | 'standard';
  activeStyleLabel: string;
  onStopHandsFree: () => void;
}

export function FloatingOverlayPill({
  state,
  partialText,
  waveformBars,
  isHandsFree,
  position,
  scale,
  activeStyleLabel,
  onStopHandsFree,
}: FloatingOverlayPillProps) {
  const posClasses =
    position === 'top_center'
      ? 'top-20 left-1/2 -translate-x-1/2'
      : position === 'bottom_right'
        ? 'bottom-5 right-6'
        : 'bottom-5 left-1/2 -translate-x-1/2';

  const padClass = scale === 'compact' ? 'px-3.5 py-2' : 'px-4 py-2.5';

  return (
    <aside
      aria-label="Dictation overlay status"
      data-testid="floating-overlay-pill"
      data-overlay-state={state}
      className={`fixed z-40 ${posClasses} pointer-events-auto transition-transform duration-150`}
    >
      <div
        className={`flex items-center gap-3 rounded-xl border border-slate-200 bg-white/95 text-slate-900 shadow-lg backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100 ${padClass} max-w-[540px]`}
      >
        {/* State Icon */}
        <div className="flex shrink-0 items-center gap-2">
          {state === 'listening' && (
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-600 text-white">
              <Mic className="h-4 w-4" aria-hidden="true" />
            </span>
          )}
          {state === 'processing' && (
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-600 text-white">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            </span>
          )}
          {state === 'done' && (
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </span>
          )}
          {state === 'error' && (
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-600 text-white">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
            </span>
          )}
          {state === 'idle' && (
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <Mic className="h-4 w-4" aria-hidden="true" />
            </span>
          )}
        </div>

        {/* Waveform Bars during active listening */}
        {state === 'listening' ? (
          <div
            className="flex h-6 items-center gap-0.5"
            aria-label="Live microphone waveform"
          >
            {waveformBars.slice(0, 14).map((val, idx) => (
              <span
                key={idx}
                className="w-1 rounded-full bg-teal-600 dark:bg-teal-400 transition-transform duration-75"
                style={{
                  height: '20px',
                  transform: `scaleY(${Math.max(0.18, val)})`,
                }}
              />
            ))}
          </div>
        ) : null}

        {/* Status / Live Partial Text */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
              {state === 'idle' && 'Overlay Ready'}
              {state === 'listening' && (isHandsFree ? 'Listening (Hands-Free)' : 'Listening')}
              {state === 'processing' && 'Cleaning'}
              {state === 'done' && 'Inserted'}
              {state === 'error' && 'Error'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{activeStyleLabel}</span>
          </div>
          {partialText ? (
            <p className="truncate text-xs text-slate-700 dark:text-slate-200 max-w-[320px]">
              {partialText}
            </p>
          ) : null}
        </div>

        {state === 'listening' && isHandsFree ? (
          <button
            type="button"
            onClick={onStopHandsFree}
            className="shrink-0 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 whitespace-nowrap"
          >
            Stop
          </button>
        ) : null}
      </div>
    </aside>
  );
}
