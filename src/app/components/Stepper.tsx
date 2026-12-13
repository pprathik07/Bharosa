/**
 * @name Stepper.tsx
 * @functionality Slim progress bar: Talk -> Confirm -> Results with words always on screen, and "Question n of total" while confirming.
 * @layer app (UI)
 * @see D33, D89, D109 (4), D111
 */
import type { JSX } from 'react';
import type { FactsTableRow, PhraseKey, StateName } from '../../domain/outputs';
import type { FactKey, Lang } from '../../domain/types';
import { Bi } from './Bi';
import { CheckIcon } from './Icons';
import { progressOf } from './progress';
import { label } from './text';
import { cx } from './ui';

const STEPS: readonly PhraseKey[] = ['ui_step_talk', 'ui_step_confirm', 'ui_step_results'];

export type StepStatus = 'done' | 'current' | 'todo';

const STEP_TEXT: Readonly<Record<StepStatus, string>> = { done: 'text-ink', current: 'text-primary', todo: 'text-muted' };
const STEP_DOT: Readonly<Record<StepStatus, string>> = {
  done: 'border-confirmed bg-confirmed-bg text-confirmed',
  current: 'border-primary-fill bg-primary-fill text-on-primary',
  todo: 'border-line-strong',
};

/** A call stopped before any result lights no step: nothing is open any more (D89). */
export function stepStatuses(state: StateName, hasResults: boolean): StepStatus[] {
  if (state === 'CLOSED' && !hasResults) return STEPS.map((_, i) => (i === 0 ? 'done' : 'todo'));
  const stage = state === 'GREETING' || state === 'DESCRIBE' ? 0 : state === 'CONFIRM_FACT' || state === 'READBACK' || !hasResults ? 1 : 2;
  return STEPS.map((_, i) => (i < stage ? 'done' : i === stage ? 'current' : 'todo'));
}

interface StepperProps {
  state: StateName;
  hasResults: boolean;
  required: readonly FactKey[];
  rows: readonly FactsTableRow[];
  skipped: readonly FactKey[];
  lang: Lang;
}

/** Where she is in the call: talk, confirm each detail (n of total), results. */
export function Stepper({ state, hasResults, required, rows, skipped, lang }: StepperProps): JSX.Element {
  const statuses = stepStatuses(state, hasResults);
  const progress = progressOf(state, hasResults, required, rows, skipped);
  return (
    <div className="grid gap-2">
      <ol className="flex flex-wrap justify-center gap-x-6 gap-y-2 max-md:gap-x-3">
        {STEPS.map((key, i) => {
          const status = statuses[i] ?? 'todo';
          return (
            <li key={key} className={cx('inline-flex items-center gap-2 text-md font-bold max-md:[&_.gloss]:hidden', STEP_TEXT[status])} aria-current={status === 'current' ? 'step' : undefined}>
              <span className={cx('inline-flex size-7 items-center justify-center rounded-full border-[1.5px] text-sm', STEP_DOT[status])} aria-hidden="true">
                {status === 'done' ? <CheckIcon size={14} /> : i + 1}
              </span>
              <Bi k={key} lang={lang} />
              {i === 1 && status === 'current' && progress.total > 0 && (
                <span className="rounded-full bg-primary-soft px-2 text-primary tabular-nums">
                  {label('ui_progress', lang, { n: progress.settled + 1 > progress.total ? progress.total : progress.settled + 1, total: progress.total })}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {/* The steps and the count above already say this in words; the bar only repeats it. */}
      <progress
        className="h-1 w-full appearance-none overflow-hidden rounded-full border-0 bg-line [&::-moz-progress-bar]:bg-primary-fill [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-primary-fill [&::-webkit-progress-value]:transition-[width]"
        max={100} value={progress.percent} aria-hidden="true" />
    </div>
  );
}
