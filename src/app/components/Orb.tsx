/**
 * @name Orb.tsx
 * @functionality The voice orb: one state at a time (listening, thinking, speaking, paused, needs help, ended), each with an icon and words; a button in the browser flow, a status on a call. After three seconds of thinking the label becomes "Still working…".
 * @layer app (UI)
 * @see docs/decisions.md D15, D66 (4), D109 (2), D111
 */
import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import type { PhraseKey } from '../../domain/outputs';
import type { Lang } from '../../domain/types';
import { Bi } from './Bi';
import { MicIcon, MicOffIcon } from './Icons';
import type { OrbState, OrbView } from './orbState';
import { label } from './text';
import { cx } from './ui';

/** After this long thinking, the label switches so a slow turn never looks frozen (D111). */
const STILL_WORKING_MS = 3000;

// The orb shrinks on phones so the docked controls stay short (D109 (1)). Stitch uses ~112px on desktop.
const ORB = 'relative inline-flex size-28 items-center justify-center rounded-full transition-transform max-md:size-16 max-md:[&_svg]:size-[26px]';
const ORB_STATE: Readonly<Record<OrbState, string>> = {
  listening: 'animate-orb-pulse bg-primary-fill text-on-primary shadow-[0_0_0_5px_var(--listening-pulse),0_0_0_14px_var(--accent-soft)]',
  thinking: 'bg-primary-fill text-on-primary',
  speaking: 'bg-primary-fill text-on-primary',
  paused: 'bg-primary-fill text-on-primary',
  help: 'border-2 border-not bg-not-bg text-not',
  ended: 'border border-line-strong bg-surface-2 text-muted',
};
// Each bar starts a little later, so the five read as a voice level.
const BAR_DELAYS = ['[animation-delay:0ms]', '[animation-delay:120ms]', '[animation-delay:240ms]', '[animation-delay:360ms]', '[animation-delay:480ms]'] as const;

function OrbFace({ state }: { state: OrbState }): JSX.Element {
  if (state === 'speaking') {
    return (
      <span className="flex h-[34px] items-center gap-1" aria-hidden="true">
        {BAR_DELAYS.map((delay) => (
          <i key={delay} className={cx('block h-3 w-[5px] animate-orb-bars rounded-[3px] bg-on-primary', delay)} />
        ))}
      </span>
    );
  }
  if (state === 'thinking') {
    return (
      <span className="relative size-9 animate-orb-turn" aria-hidden="true">
        <i className="absolute top-0 left-[14px] size-2 rounded-full bg-on-primary" />
        <i className="absolute bottom-0.5 left-0.5 size-2 rounded-full bg-on-primary opacity-75" />
        <i className="absolute right-0.5 bottom-0.5 size-2 rounded-full bg-on-primary opacity-50" />
      </span>
    );
  }
  return state === 'help' || state === 'ended' ? <MicOffIcon size={32} /> : <MicIcon size={32} />;
}

function thinkingLabel(base: PhraseKey, longWait: boolean): PhraseKey {
  if (base !== 'ui_thinking') return base;
  return longWait ? 'ui_still_working' : 'ui_thinking';
}

interface OrbProps {
  view: OrbView;
  lang: Lang;
  /** Present in the browser flow, where the orb is the mic button; absent on a call, which is hands-free. */
  onTap?: () => void;
  disabled?: boolean;
}

export function Orb({ view, lang, onTap, disabled = false }: OrbProps): JSX.Element {
  const [longWait, setLongWait] = useState(false);
  useEffect(() => {
    if (view.state !== 'thinking') {
      setLongWait(false);
      return undefined;
    }
    const id = window.setTimeout(() => {
      setLongWait(true);
    }, STILL_WORKING_MS);
    return () => {
      window.clearTimeout(id);
    };
  }, [view.state]);

  const labelKey = thinkingLabel(view.labelKey, longWait);
  const face = (
    <span className={cx(ORB, ORB_STATE[view.state])}>
      {view.state === 'listening' && (
        <>
          <span className="pointer-events-none absolute inset-0 animate-orb-ring rounded-full bg-listening motion-reduce:hidden" aria-hidden="true" />
          <span className="pointer-events-none absolute inset-0 animate-orb-ring rounded-full bg-listening motion-reduce:hidden [animation-delay:1.2s]" aria-hidden="true" />
        </>
      )}
      <span className="relative inline-flex">
        <OrbFace state={view.state} />
      </span>
    </span>
  );
  return (
    <div className="flex flex-col items-center gap-1">
      {onTap === undefined ? (
        face
      ) : (
        <button
          type="button"
          className="rounded-full border-0 bg-transparent p-0 disabled:cursor-default [&:active>span]:scale-96"
          aria-label={label(labelKey, lang)}
          aria-pressed={view.state === 'listening'}
          disabled={disabled}
          onClick={onTap}
        >
          {face}
        </button>
      )}
      <span className="text-center font-extrabold whitespace-nowrap" role="status">
        <Bi k={labelKey} lang={lang} className="flex-nowrap" />
      </span>
    </div>
  );
}
