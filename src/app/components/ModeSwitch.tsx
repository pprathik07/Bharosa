/**
 * @name ModeSwitch.tsx
 * @functionality Header switch "Browser mode | Call mode": the active segment is the visible mode badge; Call is greyed out unless a call is possible here.
 * @layer app (UI)
 * @see docs/voice-call.md, docs/decisions.md D61, D66 (1), D83
 */
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import { blockerNotice } from '../call/useCallStatus';
import type { CallBlocker } from '../call/useCallStatus';
import { BROWSER_PATH } from '../config';
import { label } from './text';
import { segmented } from './segmented';

export type AppMode = 'browser' | 'call';

interface ModeSwitchProps {
  mode: AppMode;
  callBlocker: CallBlocker;
  lang: Lang;
}

/** Plain links: each mode is its own page, so nothing carries over between them (D19). */
export function ModeSwitch({ mode, callBlocker, lang }: ModeSwitchProps): JSX.Element {
  const callUsable = callBlocker === null || mode === 'call';
  return (
    <div className="inline-flex items-center gap-2 max-md:order-1 max-md:basis-full max-md:justify-end">
      <nav className={segmented} aria-label={`${label('ui_mode_browser', lang)} / ${label('ui_mode_call', lang)}`}>
        <a href={BROWSER_PATH} aria-current={mode === 'browser' ? 'page' : undefined}>
          {label('ui_mode_browser', lang)}
        </a>
        {callUsable ? (
          <a href="/call" aria-current={mode === 'call' ? 'page' : undefined}>
            {label('ui_mode_call', lang)}
          </a>
        ) : (
          <span aria-disabled="true" title={label(blockerNotice(callBlocker), lang)}>
            {label('ui_mode_call', lang)}
          </span>
        )}
      </nav>
    </div>
  );
}
