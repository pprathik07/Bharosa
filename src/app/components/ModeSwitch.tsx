/**
 * @name ModeSwitch.tsx
 * @functionality Header switch "Browser mode | Call mode": the active segment is the visible mode badge; Call is greyed out unless a call is possible here.
 * @layer app (UI)
 * @see docs/voice-call.md, docs/decisions.md D61, D66 (1)
 */
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import { label } from './text';

export type AppMode = 'browser' | 'call';

interface ModeSwitchProps {
  mode: AppMode;
  callReady: boolean;
  lang: Lang;
}

/** Plain links: each mode is its own page, so nothing carries over between them (D19). */
export function ModeSwitch({ mode, callReady, lang }: ModeSwitchProps): JSX.Element {
  const callUsable = callReady || mode === 'call';
  return (
    <div className="mode-switch">
      <nav className="segmented" aria-label={`${label('ui_mode_browser', lang)} / ${label('ui_mode_call', lang)}`}>
        <a href="/" aria-current={mode === 'browser' ? 'page' : undefined}>
          {label('ui_mode_browser', lang)}
        </a>
        {callUsable ? (
          <a href="/call" aria-current={mode === 'call' ? 'page' : undefined}>
            {label('ui_mode_call', lang)}
          </a>
        ) : (
          <span aria-disabled="true" title={label('ui_call_needs_keys', lang)}>
            {label('ui_mode_call', lang)}
          </span>
        )}
      </nav>
    </div>
  );
}
