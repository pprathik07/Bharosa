/**
 * @name DemoControls.tsx
 * @functionality Prototype controls: scripted callers and the mic-blocked toggle (not part of the product).
 * @layer app (UI)
 * @see D33
 */
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import type { DemoPathId } from '../../i18n/samples';
import { DEMO_PATHS } from '../../i18n/samples';
import type { DemoState } from '../hooks/useSession';
import { MicOffIcon } from './Icons';
import { label } from './text';

interface DemoControlsProps {
  demo: DemoState;
  lang: Lang;
  onChoose: (path: DemoPathId | null) => void;
  onToggleMic: () => void;
}

/**
 * Scripted callers for reviewers on a laptop with no Telugu voice. Clearly marked as not the product;
 * each mic tap plays the next answer through the same SimulatedInput port a microphone uses.
 */
export function DemoControls({ demo, lang, onChoose, onToggleMic }: DemoControlsProps): JSX.Element {
  return (
    <section className="demo" aria-labelledby="demo-title">
      <p className="demo-head">
        <strong id="demo-title" className="label-caps">
          {label('ui_demo_title', lang)}
        </strong>{' '}
        <span className="muted">{label('ui_demo_note', lang)}</span>
      </p>
      <div className="demo-paths">
        <button type="button" className="demo-chip" aria-pressed={demo.path === null && !demo.micBlocked} onClick={() => { onChoose(null); }}>
          {label('demo_none', lang)}
        </button>
        {DEMO_PATHS.map((path) => (
          <button
            key={path.id}
            type="button"
            className="demo-chip"
            aria-pressed={demo.path === path.id}
            onClick={() => {
              onChoose(path.id);
            }}
          >
            {label(path.label, lang)}
          </button>
        ))}
        <button type="button" className="demo-chip demo-chip-toggle" aria-pressed={demo.micBlocked} onClick={onToggleMic}>
          <MicOffIcon size={18} />
          {label('demo_mic_blocked', lang)}
        </button>
      </div>
    </section>
  );
}
