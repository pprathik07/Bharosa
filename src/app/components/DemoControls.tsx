/**
 * @name DemoControls.tsx
 * @functionality Prototype controls, collapsed under "Demo scenarios" (open on load with ?demo=1): scripted callers and the mic-blocked toggle, not part of the product.
 * @layer app (UI)
 * @see D33, D66 (3)
 */
import { useMemo } from 'react';
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import type { DemoPathId } from '../../i18n/samples';
import { DEMO_PATHS } from '../../i18n/samples';
import { demoRequested } from '../config';
import type { DemoState } from '../hooks/useSession';
import { ChevronIcon, MicOffIcon } from './Icons';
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
  // Read once: the section stays as she leaves it after that.
  const openOnLoad = useMemo(() => demoRequested(window.location.search), []);
  return (
    <details className="demo" open={openOnLoad}>
      <summary className="demo-summary">
        <ChevronIcon size={18} />
        <span>{label('ui_demo_scenarios', lang)}</span>
      </summary>
      <p className="demo-note">{label('ui_demo_note', lang)}</p>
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
    </details>
  );
}
