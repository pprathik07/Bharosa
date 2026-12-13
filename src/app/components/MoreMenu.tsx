/**
 * @name MoreMenu.tsx
 * @functionality The header's one "More" menu: theme, start over, Set the voice, demo scenarios, and the mode note; closed by Escape or a click outside.
 * @layer app (UI)
 * @see docs/decisions.md D21, D24, D66 (1), D111
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import { CheckIcon, CodeIcon, MoonIcon, MoreIcon, RestartIcon, SpeakerIcon, SunIcon } from './Icons';
import { label } from './text';
import type { Theme } from './Header';
import type { VoicePace } from './VoiceSettings';
import { VoiceSettings } from './VoiceSettings';

const menuItem = 'flex min-h-11 items-center gap-3 rounded-sm px-3 py-2 text-left text-md hover:bg-surface-2';

interface MoreMenuProps {
  lang: Lang;
  theme: Theme;
  /** Null on /call, which has no extraction mode to report. */
  aiExtraction: boolean | null;
  onTheme: () => void;
  onStartOver: () => void;
  /** Browser flow only: shows or hides the scripted demo callers (D33, D109 (5)). */
  demo?: { open: boolean; onToggle: () => void };
  /** Browser flow only: Set the voice (D111). */
  voice?: {
    readAloud: boolean;
    pace: VoicePace;
    onReadAloud: (on: boolean) => void;
    onPace: (pace: VoicePace) => void;
  };
}

export function MoreMenu({ lang, theme, aiExtraction, onTheme, onStartOver, demo, voice }: MoreMenuProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open && !voiceOpen) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      setVoiceOpen(false);
      buttonRef.current?.focus();
    };
    const onClick = (event: MouseEvent): void => {
      if (event.target instanceof Node && rootRef.current?.contains(event.target) !== true) {
        setOpen(false);
        setVoiceOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open, voiceOpen]);

  const choose = (action: () => void): void => {
    setOpen(false);
    setVoiceOpen(false);
    action();
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="inline-flex size-11 items-center justify-center rounded-full border border-line-strong bg-surface text-muted hover:border-primary hover:text-primary"
        aria-label={label('ui_more', lang)}
        title={label('ui_more', lang)}
        aria-expanded={open || voiceOpen}
        aria-controls={menuId}
        onClick={() => {
          setVoiceOpen(false);
          setOpen((v) => !v);
        }}
      >
        <MoreIcon size={22} />
      </button>
      {open && (
        <div
          id={menuId}
          className="absolute top-[calc(100%+8px)] right-0 z-10 grid w-[min(320px,calc(100vw-32px))] gap-1 rounded-md border border-line-strong bg-surface p-2 shadow-pop"
        >
          <button
            type="button"
            className={menuItem}
            onClick={() => {
              choose(onTheme);
            }}
          >
            {theme === 'dark' ? <SunIcon size={20} /> : <MoonIcon size={20} />}
            <span>{label('ui_theme', lang)}</span>
          </button>
          {voice !== undefined && (
            <button
              type="button"
              className={menuItem}
              onClick={() => {
                setOpen(false);
                setVoiceOpen(true);
              }}
            >
              <SpeakerIcon size={20} />
              <span>{label('ui_voice_settings', lang)}</span>
            </button>
          )}
          <button
            type="button"
            className={menuItem}
            onClick={() => {
              choose(onStartOver);
            }}
          >
            <RestartIcon size={20} />
            <span>{label('ui_start_over', lang)}</span>
          </button>
          {demo !== undefined && (
            <button
              type="button"
              className={menuItem}
              aria-pressed={demo.open}
              onClick={() => {
                choose(demo.onToggle);
              }}
            >
              <CodeIcon size={20} />
              <span>{label('ui_demo_scenarios', lang)}</span>
            </button>
          )}
          <a className={`${menuItem} text-ink no-underline`} href="/tests">
            <CheckIcon size={20} />
            <span>{label('ui_run_tests', lang)}</span>
          </a>
          {aiExtraction !== null && (
            <p className="grid gap-1 border-t border-line px-3 py-2 text-sm text-muted">
              <strong className="text-confirmed">{label(aiExtraction ? 'ui_mode_ai' : 'ui_mode_basic', lang)}</strong>
              <span>{label(aiExtraction ? 'ui_mode_ai_hint' : 'ui_mode_basic_hint', lang)}</span>
            </p>
          )}
        </div>
      )}
      {voiceOpen && voice !== undefined && (
        <VoiceSettings
          lang={lang}
          readAloud={voice.readAloud}
          pace={voice.pace}
          onReadAloud={voice.onReadAloud}
          onPace={voice.onPace}
          onClose={() => {
            setVoiceOpen(false);
          }}
        />
      )}
    </div>
  );
}
