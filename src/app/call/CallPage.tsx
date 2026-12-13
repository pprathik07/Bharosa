/**
 * @name CallPage.tsx
 * @functionality The /call page: the shared stage (start, live call, failure card), the transcript drawer, and the existing facts and verdict columns from `bharosa.view`.
 * @layer app (UI)
 * @see docs/voice-call.md (Call page), docs/decisions.md D46, D61, D64, D66, D109
 */
import { useEffect, useMemo, useState } from 'react';
import type { JSX } from 'react';
import { localize } from '../../conversation/outputs';
import { requiredFacts } from '../../domain/requiredFacts';
import type { Lang, Scheme } from '../../domain/types';
import { useTheme } from '../theme';
import { DEFAULT_LANG } from '../config';
import { loadAppData } from '../data';
import { DataErrorScreen } from '../components/DataErrorScreen';
import type { FactsView } from '../components/FactsColumn';
import { FactsColumn } from '../components/FactsColumn';
import type { HistoryItem } from '../components/History';
import { History } from '../components/History';
import { Header, SampleBanner } from '../components/Header';
import { ResultsPanel, SchemesPreview } from '../components/SchemesColumn';
import { label } from '../components/text';
import { SMS_QUESTION } from '../components/verdicts';
import { CallStage } from './CallStage';
import { useCallRoom } from './useCallRoom';
import { NOT_READY, useCallStatus } from './useCallStatus';
import { appFrame, column, layout, rail } from '../components/ui';

function CallScreen({ schemes }: { schemes: readonly Scheme[] }): JSX.Element {
  const [uiLang, setUiLang] = useState<Lang>(DEFAULT_LANG);
  const [theme, toggleTheme] = useTheme();
  const status = useCallStatus();
  const room = useCallRoom(uiLang, status?.agentWaitSeconds ?? NOT_READY.agentWaitSeconds);
  const required = useMemo(() => requiredFacts(schemes), [schemes]);
  const { view } = room;
  const lang = view?.lang ?? uiLang;
  const results = view?.results ?? [];

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const history = useMemo<HistoryItem[]>(
    () =>
      room.conversation.entries.map((e) => ({ id: e.id, who: e.speaker === 'bharosa' ? 'agent' : 'user', text: e.text, lang: e.lang, final: e.final })),
    [room.conversation],
  );

  // The columns are the browser flow's own components, fed from the turn service's view (D61).
  const facts: FactsView = {
    lang,
    stateName: view?.state ?? 'GREETING',
    currentFact: view?.currentFact ?? null,
    skipped: view?.skipped ?? [],
    rows: view?.facts ?? [],
  };

  return (
    <div className="min-h-screen">
      <Header
        lang={lang}
        theme={theme}
        aiExtraction={null}
        mode="call"
        callBlocker={status?.blocker ?? null}
        onLanguage={(next) => {
          // The language is chosen before the call; during it, she switches by saying so (D58).
          if (room.phase !== 'live') setUiLang(next);
        }}
        onTheme={toggleTheme}
        onStartOver={room.end}
      />
      {schemes.some((s) => s.status === 'SAMPLE') && <SampleBanner lang={lang} />}
      <div className={appFrame}>
        <main className={column}>
          {results.length > 0 && (
            <ResultsPanel
              cards={results}
              sms={view?.sms ?? null}
              sessionsWithScheme={null}
              lang={lang}
              onAskSms={
                room.phase === 'live' && view !== null && SMS_QUESTION.includes(view.state)
                  ? () => {
                      room.sendText(label('chip_sms_yes', lang));
                    }
                  : null
              }
            />
          )}
          <div className={layout}>
            <div className={column}>
              <CallStage room={room} status={status} lang={lang} />
              <History items={history} lang={lang} />
            </div>
            <div className={rail}>
              <FactsColumn view={facts} required={required} />
              {results.length === 0 && <SchemesPreview schemeNames={schemes.map((s) => localize(s.name, lang))} lang={lang} />}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

export function CallPage(): JSX.Element {
  const data = useMemo(loadAppData, []);
  if (!data.ok) return <DataErrorScreen problems={data.problems} lang={DEFAULT_LANG} />;
  return <CallScreen schemes={data.schemes} />;
}
