/**
 * @name Stepper.tsx
 * @functionality Talk -> Confirm -> Results progress indicator.
 * @layer app (UI)
 * @see D33
 */
import type { JSX } from 'react';
import type { PhraseKey, StateName } from '../../domain/outputs';
import type { Lang } from '../../domain/types';
import { Bi } from './Bi';
import { CheckIcon } from './Icons';

const STEPS: readonly PhraseKey[] = ['ui_step_talk', 'ui_step_confirm', 'ui_step_results'];

function stageOf(state: StateName, hasResults: boolean): number {
  if (state === 'GREETING' || state === 'DESCRIBE') return 0;
  if (state === 'CONFIRM_FACT' || state === 'READBACK') return 1;
  return hasResults ? 2 : 1;
}

/** Where she is in the call: talk, confirm each detail, results. */
export function Stepper({ state, hasResults, lang }: { state: StateName; hasResults: boolean; lang: Lang }): JSX.Element {
  const stage = stageOf(state, hasResults);
  return (
    <ol className="stepper">
      {STEPS.map((key, i) => {
        const status = i < stage ? 'done' : i === stage ? 'current' : 'todo';
        return (
          <li key={key} className={`stepper-item is-${status}`} aria-current={status === 'current' ? 'step' : undefined}>
            <span className="stepper-dot" aria-hidden="true">
              {status === 'done' ? <CheckIcon size={16} /> : i + 1}
            </span>
            <Bi k={key} lang={lang} />
          </li>
        );
      })}
    </ol>
  );
}
