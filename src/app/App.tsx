/**
 * @name App.tsx
 * @functionality Page composition: header (with Voice|Chat and Set the voice), sample line, progress, demo panel, start or Voice/Chat stage, facts and schemes rail, results, footer.
 * @layer app (UI)
 * @see D33, D66, D109, D111
 */
import { useEffect, useMemo, useState } from 'react';
import type { JSX } from 'react';
import { localize } from '../conversation/outputs';
import { requiredFacts } from '../domain/requiredFacts';
import type { Lang, Scheme } from '../domain/types';
import type { Lexicon } from '../extraction/lexicon';
import { debugRequested, DEFAULT_LANG, demoRequested } from './config';
import { loadAppData } from './data';
import { useSession } from './hooks/useSession';
import { useVoiceReady } from './useVoiceReady';
import { useCallStatus } from './call/useCallStatus';
import { useTheme } from './theme';
import { StartCard } from './components/CallCard';
import { ChatStage } from './components/ChatStage';
import { DataErrorScreen } from './components/DataErrorScreen';
import { DebugPanel } from './components/DebugPanel';
import { DemoControls } from './components/DemoControls';
import { Dock } from './components/Dock';
import { FactsColumn } from './components/FactsColumn';
import { FooterLinks } from './components/FooterLinks';
import type { HistoryItem } from './components/History';
import { History } from './components/History';
import { Header, SampleBanner } from './components/Header';
import { ResultsPanel, SchemesPreview } from './components/SchemesColumn';
import { label } from './components/text';
import { Stepper } from './components/Stepper';
import type { StageView } from './components/ViewSwitch';
import type { VoicePace } from './components/VoiceSettings';
import { paceRate } from './components/VoiceSettings';
import { appFrame, column, layout, rail } from './components/ui';
import { SMS_QUESTION } from './components/verdicts';

interface ConversationProps {
  schemes: readonly Scheme[];
  lexicon: Lexicon;
}

function Conversation({ schemes, lexicon }: ConversationProps): JSX.Element {
  const [uiLang, setUiLang] = useState<Lang>(DEFAULT_LANG);
  const [theme, toggleTheme] = useTheme();
  const [stageView, setStageView] = useState<StageView>('voice');
  const [voicePace, setVoicePace] = useState<VoicePace>('normal');
  const callStatus = useCallStatus();
  const session = useSession(schemes, lexicon, uiLang);
  const { view } = session;
  const required = useMemo(() => requiredFacts(schemes), [schemes]);
  const showDebug = useMemo(() => debugRequested(window.location.search), []);
  // Demo callers live behind More; ?demo=1 opens them on load for a reviewer (D33, D109 (5)).
  const [demoOpen, setDemoOpen] = useState(() => demoRequested(window.location.search));
  const lang = view.lang;
  const voiceReady = useVoiceReady(lang) || session.serverSpeech;

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const history = useMemo<HistoryItem[]>(
    () =>
      view.entries.map((e) => ({
        id: String(e.id),
        who: e.who,
        text: e.text,
        lang: e.lang,
        final: true,
      })),
    [view.entries],
  );

  const hasResults = view.cards.length > 0;
  // The bar's text-summary button answers the open SMS question exactly as her typed "yes" would (rule 6).
  const askSms = SMS_QUESTION.includes(view.stateName)
    ? () => {
        session.submitText(label('chip_sms_yes', lang));
      }
    : null;

  const changeLanguage = (next: Lang): void => {
    setUiLang(next);
    // Mid-call, a new language restarts the call in that language; on the start screen it just switches.
    session.startOver(next, view.stateName !== 'GREETING');
  };

  const changePace = (pace: VoicePace): void => {
    setVoicePace(pace);
    session.setSpeechRate(paceRate(pace));
  };

  const started = view.stateName !== 'GREETING';

  return (
    <div className="min-h-screen">
      <Header
        lang={lang}
        theme={theme}
        aiExtraction={session.aiExtraction}
        mode="browser"
        // While the status is still being asked, Call mode stays a plain link rather than flashing greyed out.
        callBlocker={callStatus?.blocker ?? null}
        onLanguage={changeLanguage}
        onTheme={toggleTheme}
        onStartOver={() => {
          session.startOver(uiLang);
        }}
        demo={{
          open: demoOpen,
          onToggle: () => {
            setDemoOpen((v) => !v);
          },
        }}
        stageView={stageView}
        onStageView={setStageView}
        voice={{
          readAloud: session.readAloud,
          pace: voicePace,
          onReadAloud: session.setReadAloud,
          onPace: changePace,
        }}
      />
      {schemes.some((s) => s.status === 'SAMPLE') && <SampleBanner lang={lang} />}
      <div className={appFrame}>
        <Stepper state={view.stateName} hasResults={view.cards.length > 0} required={required} rows={view.rows} skipped={view.skipped} lang={lang} />
        {demoOpen && <DemoControls demo={view.demo} lang={lang} onChoose={session.chooseDemo} onToggleMic={session.toggleMicBlocked} />}
        <main className={column}>
          {hasResults && (
            <ResultsPanel
              cards={view.cards}
              sms={view.sms}
              sessionsWithScheme={session.sessionsWithScheme}
              lang={lang}
              onAskSms={askSms}
              onStartOver={() => {
                session.startOver(uiLang);
              }}
            />
          )}
          <div className={layout}>
            <div className={column}>
              {!started ? (
                <StartCard
                  lang={lang}
                  micAvailable={session.micAvailable}
                  voiceReady={voiceReady}
                  aiExtraction={session.aiExtraction}
                  fallbackUsed={view.fallbackUsed}
                  onStart={session.startCall}
                />
              ) : stageView === 'chat' ? (
                <ChatStage
                  view={view}
                  history={history}
                  micAvailable={session.micAvailable}
                  voiceReady={voiceReady}
                  aiExtraction={session.aiExtraction}
                  onMic={session.tapMic}
                  onText={session.submitText}
                  onStop={session.stopCall}
                  onReplay={session.replay}
                  onStartAgain={() => {
                    session.startOver(uiLang, true);
                  }}
                />
              ) : (
                <>
                  <Dock
                    view={view}
                    required={required}
                    lexicon={lexicon}
                    micAvailable={session.micAvailable}
                    voiceReady={voiceReady}
                    aiExtraction={session.aiExtraction}
                    onMic={session.tapMic}
                    onText={session.submitText}
                    onStop={session.stopCall}
                    onReplay={session.replay}
                    onReopen={session.reopen}
                    onStartAgain={() => {
                      session.startOver(uiLang, true);
                    }}
                  />
                  <History items={history} lang={lang} />
                </>
              )}
            </div>
            <div className={rail}>
              <FactsColumn view={view} required={required} onReopen={session.reopen} />
              {!hasResults && <SchemesPreview schemeNames={schemes.map((s) => localize(s.name, lang))} lang={lang} />}
              {showDebug && <DebugPanel events={view.logs} lang={lang} />}
            </div>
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
