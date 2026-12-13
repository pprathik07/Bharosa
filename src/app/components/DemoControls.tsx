/**
 * @name DemoControls.tsx
 * @functionality Prototype controls, opened from the More menu (open on load with ?demo=1): scripted callers and the mic-blocked toggle, clearly not part of the product.
 * @layer app (UI)
 * @see D33, D66 (3), D109 (5)
 */
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import type { DemoPathId } from '../../i18n/samples';
import { DEMO_PATHS } from '../../i18n/samples';
import type { DemoState } from '../hooks/useSession';
import { MicOffIcon } from './Icons';
import { label } from './text';

const demoChip =
  'inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong bg-surface px-3 text-sm font-semibold hover:border-primary-fill aria-pressed:border-primary-fill aria-pressed:bg-primary-fill aria-pressed:text-on-primary';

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
    <section className="flex flex-col gap-2 rounded-md border border-dashed border-line-strong bg-surface p-3" aria-labelledby="demo-title">
      <h2 id="demo-title" className="text-md font-bold text-muted">
        {label('ui_demo_scenarios', lang)}
      </h2>
      <p className="text-sm text-muted">{label('ui_demo_note', lang)}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={demoChip}
          aria-pressed={demo.path === null && !demo.micBlocked}
          onClick={() => {
            onChoose(null);
          }}
        >
          {label('demo_none', lang)}
        </button>
        {DEMO_PATHS.map((path) => (
          <button
            key={path.id}
            type="button"
            className={demoChip}
            aria-pressed={demo.path === path.id}
            onClick={() => {
              onChoose(path.id);
            }}
          >
            {label(path.label, lang)}
          </button>
        ))}
        <button type="button" className={demoChip} aria-pressed={demo.micBlocked} onClick={onToggleMic}>
          <MicOffIcon size={18} />
          {label('demo_mic_blocked', lang)}
        </button>
      </div>
    </section>
  );
}
