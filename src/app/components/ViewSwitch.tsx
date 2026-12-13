/**
 * @name ViewSwitch.tsx
 * @functionality Browser-only Voice | Chat presentation toggle (D111). Same session; Chat opens the thread as the main view.
 * @layer app (UI)
 * @see docs/decisions.md D111
 */
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import { label } from './text';
import { segmented } from './segmented';

export type StageView = 'voice' | 'chat';

interface ViewSwitchProps {
  view: StageView;
  lang: Lang;
  onChange: (view: StageView) => void;
}

export function ViewSwitch({ view, lang, onChange }: ViewSwitchProps): JSX.Element {
  return (
    <div className={segmented} role="group" aria-label={`${label('ui_mode_voice', lang)} / ${label('ui_mode_chat', lang)}`}>
      <button
        type="button"
        aria-pressed={view === 'voice'}
        onClick={() => {
          onChange('voice');
        }}
      >
        {label('ui_mode_voice', lang)}
      </button>
      <button
        type="button"
        aria-pressed={view === 'chat'}
        onClick={() => {
          onChange('chat');
        }}
      >
        {label('ui_mode_chat', lang)}
      </button>
    </div>
  );
}
