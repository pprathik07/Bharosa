/**
 * @name Header.tsx
 * @functionality Top bar (wordmark, mode badge, theme, start over, language) and the SAMPLE DATA banner.
 * @layer app (UI)
 * @see D13, D33
 */
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import { LANGS } from '../../domain/types';
import { LANGUAGE_NAMES } from '../../i18n/samples';
import { MoonIcon, RestartIcon, SunIcon } from './Icons';
import { label } from './text';

export type Theme = 'light' | 'dark';

interface HeaderProps {
  lang: Lang;
  theme: Theme;
  fallbackUsed: boolean;
  aiExtraction: boolean;
  onLanguage: (lang: Lang) => void;
  onTheme: () => void;
  onStartOver: () => void;
}

export function Header({ lang, theme, fallbackUsed, aiExtraction, onLanguage, onTheme, onStartOver }: HeaderProps): JSX.Element {
  return (
    <header className="topbar">
      <a className="wordmark" href="/" aria-label={label('ui_app_name', 'en')}>
        <span className="wordmark-te" lang="te">
          {label('ui_app_name', 'te')}
        </span>
        <span className="wordmark-en">{label('ui_app_name', 'en')}</span>
      </a>
      <div className="topbar-controls">
        {/* Says plainly that nothing needs a key: the app is fully usable as shipped (D2, D21). */}
        <span className="pill pill-mode" title={label(aiExtraction ? 'ui_mode_ai_hint' : 'ui_mode_basic_hint', lang)}>
          {label(aiExtraction ? 'ui_mode_ai' : 'ui_mode_basic', lang)}
        </span>
        {fallbackUsed && <span className="pill pill-quiet">{label('ui_fallback_used', lang)}</span>}
        <button type="button" className="icon-button" aria-label={label('ui_theme', lang)} title={label('ui_theme', lang)} onClick={onTheme}>
          {theme === 'dark' ? <SunIcon size={20} /> : <MoonIcon size={20} />}
        </button>
        <button type="button" className="icon-button" aria-label={label('ui_start_over', lang)} title={label('ui_start_over', lang)} onClick={onStartOver}>
          <RestartIcon size={20} />
        </button>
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
      </div>
    </header>
  );
}

export function SampleBanner({ lang }: { lang: Lang }): JSX.Element {
  return (
    <div className="banner" role="note">
      <strong>{label('ui_banner_strong', lang)}</strong>, {label('ui_banner', lang)}
    </div>
  );
}
