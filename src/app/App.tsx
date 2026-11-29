/**
 * @name App.tsx
 * @functionality Page composition: header, banner, stepper, demo controls, call / facts / schemes columns, footer.
 * @layer app (UI)
 * @see D33
 */
import { useEffect, useMemo, useState } from 'react';
import type { JSX } from 'react';
import { localize } from '../conversation/outputs';
import { requiredFacts } from '../domain/requiredFacts';
import type { Lang, Scheme } from '../domain/types';
import type { Lexicon } from '../extraction/lexicon';
import { debugRequested, DEFAULT_LANG } from './config';
import { loadAppData } from './data';
import { useSession } from './hooks/useSession';
import { useVoiceReady } from './useVoiceReady';
import { Bi } from './components/Bi';
import { CallCard } from './components/CallCard';
import { DataErrorScreen } from './components/DataErrorScreen';
import { DebugPanel } from './components/DebugPanel';
import { DemoControls } from './components/DemoControls';
import { Dock } from './components/Dock';
import { FactsColumn } from './components/FactsColumn';
import { FooterLinks } from './components/FooterLinks';
import type { Theme } from './components/Header';
import { Header, SampleBanner } from './components/Header';
import { SchemesColumn } from './components/SchemesColumn';
import { Stepper } from './components/Stepper';
import { label } from './components/text';

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Theme lives in memory only: nothing is persisted (D19). */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(systemTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return [
    theme,
    () => {
      setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
    },
  ];
}

interface ConversationProps {
  schemes: readonly Scheme[];
  lexicon: Lexicon;
}

function Conversation({ schemes, lexicon }: ConversationProps): JSX.Element {
  const [uiLang, setUiLang] = useState<Lang>(DEFAULT_LANG);
  const [theme, toggleTheme] = useTheme();
  const session = useSession(schemes, lexicon, uiLang);
  const { view } = session;
  const required = useMemo(() => requiredFacts(schemes), [schemes]);
  const showDebug = useMemo(() => debugRequested(window.location.search), []);
  const lang = view.lang;
  const voiceReady = useVoiceReady(lang) || session.serverSpeech;

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const changeLanguage = (next: Lang): void => {
    setUiLang(next);
    // Mid-call, a new language restarts the call in that language; on the start screen it just switches.
    session.startOver(next, view.stateName !== 'GREETING');
  };

  return (
    <div className="page">
      <Header
        lang={lang}
        theme={theme}
        fallbackUsed={view.fallbackUsed}
        aiExtraction={session.aiExtraction}
        onLanguage={changeLanguage}
        onTheme={toggleTheme}
        onStartOver={() => {
          session.startOver(uiLang);
        }}
      />
      {schemes.some((s) => s.status === 'SAMPLE') && <SampleBanner lang={lang} />}
      <div className="app">
        <Stepper state={view.stateName} hasResults={view.cards.length > 0} lang={lang} />
        <p className="ai-line">
          <span className="ai-tag">{label('ui_ai_tag', lang)}</span>
          <Bi k="ui_ai_disclosure" lang={lang} />
        </p>
        <DemoControls demo={view.demo} lang={lang} onChoose={session.chooseDemo} onToggleMic={session.toggleMicBlocked} />
        <main className="layout">
          <div className="col col-call">
            <CallCard view={view} micAvailable={session.micAvailable} voiceReady={voiceReady} onStart={session.startCall} onText={session.submitText} />
            <Dock
              view={view}
              micAvailable={session.micAvailable}
              onMic={session.tapMic}
              onText={session.submitText}
              onStop={session.stopCall}
              onReplay={session.replay}
              onReopen={session.reopen}
              onStartAgain={() => {
                session.startOver(uiLang, true);
              }}
            />
          </div>
          <div className="col">
            <FactsColumn view={view} required={required} onReopen={session.reopen} />
          </div>
          <div className="col">
            <SchemesColumn
              cards={view.cards}
              sms={view.sms}
              schemeNames={schemes.map((s) => localize(s.name, lang))}
              sessionsWithScheme={session.sessionsWithScheme}
              lang={lang}
            />
            {showDebug && <DebugPanel events={view.logs} lang={lang} />}
          </div>
        </main>
        <FooterLinks lang={lang} />
      </div>
    </div>
  );
}

export function App(): JSX.Element {
  const data = useMemo(loadAppData, []);
  if (!data.ok) return <DataErrorScreen problems={data.problems} lang={DEFAULT_LANG} />;
  return <Conversation schemes={data.schemes} lexicon={data.lexicon} />;
}
