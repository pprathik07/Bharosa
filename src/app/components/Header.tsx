/**
 * @name Header.tsx
 * @functionality Top bar (wordmark, Browser | Call switch, language switch, one More menu) and the thin SAMPLE DATA line.
 * @layer app (UI)
 * @see D13, D33, D66 (1, 2)
 */
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import { LANGS } from '../../domain/types';
import { LANGUAGE_NAMES } from '../../i18n/samples';
import type { AppMode } from './ModeSwitch';
import { ModeSwitch } from './ModeSwitch';
import { MoreMenu } from './MoreMenu';
import { label } from './text';

export type Theme = 'light' | 'dark';

interface HeaderProps {
  lang: Lang;
  theme: Theme;
  /** Null on /call, which has no extraction mode to report. */
  aiExtraction: boolean | null;
  mode: AppMode;
  callReady: boolean;
  onLanguage: (lang: Lang) => void;
  onTheme: () => void;
  onStartOver: () => void;
}

export function Header({ lang, theme, aiExtraction, mode, callReady, onLanguage, onTheme, onStartOver }: HeaderProps): JSX.Element {
  return (
    <header className="topbar">
      <a className="wordmark" href="/" aria-label={label('ui_app_name', 'en')}>
        <span className="wordmark-te" lang="te">
          {label('ui_app_name', 'te')}
        </span>
        <span className="wordmark-en">{label('ui_app_name', 'en')}</span>
      </a>
      <div className="topbar-controls">
        <ModeSwitch mode={mode} callReady={callReady} lang={lang} />
        <div className="segmented" role="group" aria-label={label('ui_language', lang)}>
          {LANGS.map((option) => (
            <button
              key={option}
              type="button"
              lang={option}
              aria-pressed={option === lang}
              onClick={() => {
                onLanguage(option);
              }}
            >
              {LANGUAGE_NAMES[option]}
            </button>
          ))}
        </div>
        <MoreMenu lang={lang} theme={theme} aiExtraction={aiExtraction} onTheme={onTheme} onStartOver={onStartOver} />
      </div>
    </header>
  );
}

/** One thin line, always visible: these are sample rules, not real criteria (D13). */
export function SampleBanner({ lang }: { lang: Lang }): JSX.Element {
  return (
    <p className="banner" role="note">
      <strong>{label('ui_banner_strong', lang)}</strong> · {label('ui_banner', lang)}
    </p>
  );
}
