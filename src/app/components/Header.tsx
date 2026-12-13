/**
 * @name Header.tsx
 * @functionality Top bar (wordmark, Browser | Call, Voice | Chat on the browser flow, language, More) and the thin SAMPLE DATA line.
 * @layer app (UI)
 * @see D13, D33, D66 (1, 2), D111
 */
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import { LANGS } from '../../domain/types';
import { LANGUAGE_NAMES } from '../../i18n/samples';
import type { AppMode } from './ModeSwitch';
import { ModeSwitch } from './ModeSwitch';
import type { CallBlocker } from '../call/useCallStatus';
import { MoreMenu } from './MoreMenu';
import type { StageView } from './ViewSwitch';
import { ViewSwitch } from './ViewSwitch';
import type { VoicePace } from './VoiceSettings';
import { label } from './text';
import { segmented } from './segmented';

export type Theme = 'light' | 'dark';

interface HeaderProps {
  lang: Lang;
  theme: Theme;
  /** Null on /call, which has no extraction mode to report. */
  aiExtraction: boolean | null;
  mode: AppMode;
  callBlocker: CallBlocker;
  onLanguage: (lang: Lang) => void;
  onTheme: () => void;
  onStartOver: () => void;
  demo?: { open: boolean; onToggle: () => void };
  /** Browser flow only (D111). */
  stageView?: StageView;
  onStageView?: (view: StageView) => void;
  voice?: {
    readAloud: boolean;
    pace: VoicePace;
    onReadAloud: (on: boolean) => void;
    onPace: (pace: VoicePace) => void;
  };
}

export function Header({
  lang,
  theme,
  aiExtraction,
  mode,
  callBlocker,
  onLanguage,
  onTheme,
  onStartOver,
  demo,
  stageView,
  onStageView,
  voice,
}: HeaderProps): JSX.Element {
  return (
    <header className="flex items-center justify-between gap-3 border-b border-line bg-surface px-6 py-3 max-md:flex-wrap max-md:px-4 max-md:py-2">
      <a className="inline-flex items-baseline gap-2 text-ink no-underline" href="/" aria-label={label('ui_app_name', 'en')}>
        <span className="text-xl font-extrabold text-primary" lang="te">
          {label('ui_app_name', 'te')}
        </span>
        <span className="text-lg font-semibold max-md:hidden">{label('ui_app_name', 'en')}</span>
      </a>
      <div className="flex items-center gap-2 max-md:contents">
        <ModeSwitch mode={mode} callBlocker={callBlocker} lang={lang} />
        {stageView !== undefined && onStageView !== undefined && <ViewSwitch view={stageView} lang={lang} onChange={onStageView} />}
        <div className={`${segmented} max-md:ml-auto`} role="group" aria-label={label('ui_language', lang)}>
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
        <MoreMenu lang={lang} theme={theme} aiExtraction={aiExtraction} onTheme={onTheme} onStartOver={onStartOver} demo={demo} voice={voice} />
      </div>
    </header>
  );
}

/** One thin line, always visible: these are sample rules, not real criteria (D13, D111). */
export function SampleBanner({ lang }: { lang: Lang }): JSX.Element {
  return (
    <p className="border-b border-accent bg-banner-bg px-4 py-1.5 text-center text-sm text-banner-text" role="note">
      <strong>{label('ui_banner_strong', lang)}</strong> · {label('ui_banner', lang)}
    </p>
  );
}
