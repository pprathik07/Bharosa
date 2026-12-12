/**
 * @name MoreMenu.tsx
 * @functionality The header's one "More" menu: theme, start over, and the mode note (basic or AI extraction on), closed by Escape or a click outside.
 * @layer app (UI)
 * @see docs/decisions.md D21, D24, D66 (1)
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import { MoonIcon, MoreIcon, RestartIcon, SunIcon } from './Icons';
import { label } from './text';
import type { Theme } from './Header';

interface MoreMenuProps {
  lang: Lang;
  theme: Theme;
  /** Null on /call, which has no extraction mode to report. */
  aiExtraction: boolean | null;
  onTheme: () => void;
  onStartOver: () => void;
}

export function MoreMenu({ lang, theme, aiExtraction, onTheme, onStartOver }: MoreMenuProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onClick = (event: MouseEvent): void => {
      if (event.target instanceof Node && rootRef.current?.contains(event.target) !== true) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  const choose = (action: () => void): void => {
    setOpen(false);
    action();
  };

  return (
    <div className="more" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="icon-button"
        aria-label={label('ui_more', lang)}
        title={label('ui_more', lang)}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          setOpen((v) => !v);
        }}
      >
        <MoreIcon size={22} />
      </button>
      {open && (
        <div id={menuId} className="more-panel">
          <button
            type="button"
            className="more-item"
            onClick={() => {
              choose(onTheme);
            }}
          >
            {theme === 'dark' ? <SunIcon size={20} /> : <MoonIcon size={20} />}
            <span>{label('ui_theme', lang)}</span>
          </button>
          <button
            type="button"
            className="more-item"
            onClick={() => {
              choose(onStartOver);
            }}
          >
            <RestartIcon size={20} />
            <span>{label('ui_start_over', lang)}</span>
          </button>
          {aiExtraction !== null && (
            // Says plainly that nothing needs a key: the app is fully usable as shipped (D2, D21).
            <p className="more-note">
              <strong>{label(aiExtraction ? 'ui_mode_ai' : 'ui_mode_basic', lang)}</strong>
              <span>{label(aiExtraction ? 'ui_mode_ai_hint' : 'ui_mode_basic_hint', lang)}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
