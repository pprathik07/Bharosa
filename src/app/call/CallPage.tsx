/**
 * @name CallPage.tsx
 * @functionality The /call page: start or end a LiveKit call, show Bharosa's words, and draw the existing facts and verdict columns from `bharosa.view`.
 * @layer app (UI)
 * @see docs/voice-call.md (Call page), docs/decisions.md D46, D61, D64, D66
 */
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { localize } from '../../conversation/outputs';
import { requiredFacts } from '../../domain/requiredFacts';
import type { Lang, Scheme } from '../../domain/types';
import { useTheme } from '../theme';
import { DEFAULT_LANG } from '../config';
import { loadAppData } from '../data';
import { Bi } from '../components/Bi';
import { DataErrorScreen } from '../components/DataErrorScreen';
import type { FactsView } from '../components/FactsColumn';
import { FactsColumn } from '../components/FactsColumn';
import { Header, SampleBanner } from '../components/Header';
import { SchemesColumn } from '../components/SchemesColumn';
import { SideColumn } from '../components/SideColumn';
import { label } from '../components/text';
import { ConversationLog } from './ConversationLog';
import { LiveSpeechPanel } from './LiveSpeechPanel';
import type { CallRoom } from './useCallRoom';
import { useCallRoom } from './useCallRoom';
import type { CallStatus } from './useCallStatus';
import { useCallStatus } from './useCallStatus';

function BackLink({ lang }: { lang: Lang }): JSX.Element {
  return (
    <a className="button-link" href="/">
      {label('ui_call_back', lang)}
    </a>
  );
}

function TypedAnswer({ room, lang }: { room: CallRoom; lang: Lang }): JSX.Element {
  const [text, setText] = useState('');
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    room.sendText(text);
    setText('');
  };
  return (
    <form className="call-typed" onSubmit={submit}>
      <input
        value={text}
        aria-label={label('ui_type_placeholder', lang)}
        placeholder={label('ui_type_placeholder', lang)}
        onChange={(e) => {
          setText(e.target.value);
        }}
      />
      <button type="submit" className="button-accent">
        {label('ui_send', lang)}
      </button>
    </form>
  );
}

function CallControls({ room, status, lang }: { room: CallRoom; status: CallStatus; lang: Lang }): JSX.Element {
  // Without keys or a turn service the page says so plainly and points back to the browser flow (N10).
  if (!status.ready) {
    return (
      <div className="notice notice-info">
        <p>{label('ui_call_needs_keys', lang)}</p>
        <BackLink lang={lang} />
      </div>
    );
  }
  switch (room.phase) {
    case 'idle':
      return (
        <button type="button" className="button-accent button-xl" onClick={room.start}>
          <Bi k="ui_call_start" lang={lang} />
        </button>
      );
    case 'connecting':
      return <p className="call-phase">{label('ui_call_connecting', lang)}</p>;
    case 'live':
      return (
        <div className="call-live">
          <p className="call-phase call-phase-live">{label('ui_call_live', lang)}</p>
          {room.micOn ? null : (
            <p className="notice notice-info" role="status">
              {label('ui_call_mic_blocked', lang)}
            </p>
          )}
          <LiveSpeechPanel live={room.live} micOn={room.micOn} lang={lang} />
          <button type="button" className="button-danger" onClick={room.end}>
            {label('ui_call_end', lang)}
          </button>
          <TypedAnswer room={room} lang={lang} />
        </div>
      );
    case 'ended':
      return (
        <div className="call-live">
          <p className="call-phase">{label('ui_call_ended', lang)}</p>
          <button type="button" className="button-accent" onClick={room.start}>
            {label('ui_call_start', lang)}
          </button>
        </div>
      );
    case 'dropped':
      return (
        <div className="notice no-voice" role="alert">
          <p>{label('ui_call_dropped', lang)}</p>
          <BackLink lang={lang} />
        </div>
      );
    case 'error':
    case 'unavailable':
      return (
        <div className="notice no-voice">
          <p>{label('ui_call_error', lang)}</p>
          <BackLink lang={lang} />
        </div>
      );
  }
}

function CallScreen({ schemes }: { schemes: readonly Scheme[] }): JSX.Element {
  const [uiLang, setUiLang] = useState<Lang>(DEFAULT_LANG);
  const [theme, toggleTheme] = useTheme();
  const status = useCallStatus();
  const room = useCallRoom(uiLang);
  const required = useMemo(() => requiredFacts(schemes), [schemes]);
  const { view } = room;
  const lang = view?.lang ?? uiLang;

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // The columns are the browser flow's own components, fed from the turn service's view (D61).
  const facts: FactsView = {
    lang,
    stateName: view?.state ?? 'GREETING',
    currentFact: view?.currentFact ?? null,
    skipped: view?.skipped ?? [],
    rows: view?.facts ?? [],
  };

  return (
    <div className="page">
      <Header
        lang={lang}
        theme={theme}
        aiExtraction={null}
        mode="call"
        callReady={status.ready}
        onLanguage={(next) => {
          // The language is chosen before the call; during it, she switches by saying so (D58).
          if (room.phase !== 'live') setUiLang(next);
        }}
        onTheme={toggleTheme}
        onStartOver={room.end}
      />
      {schemes.some((s) => s.status === 'SAMPLE') && <SampleBanner lang={lang} />}
      <div className="app">
        <main className="layout">
          <div className="col col-call">
            <section className="card call-card" aria-labelledby="call-title">
              <h2 id="call-title" className="zone-title">
                <Bi k="ui_call_title" lang={lang} />
              </h2>
              <p className="hint">{label('ui_call_intro', lang)}</p>
              <CallControls room={room} status={status} lang={lang} />
              {room.phase !== 'idle' && (
                <div className="call-captions">
                  <h3 className="suggestions-title">{label('ui_transcript', lang)}</h3>
                  <ConversationLog conversation={room.conversation} lang={lang} />
                </div>
              )}
            </section>
          </div>
          <SideColumn
            resultsFirst={(view?.results ?? []).length > 0}
            facts={<FactsColumn view={facts} required={required} />}
            schemes={
              <SchemesColumn
                cards={view?.results ?? []}
                sms={view?.sms ?? null}
                schemeNames={schemes.map((s) => localize(s.name, lang))}
                sessionsWithScheme={null}
                lang={lang}
              />
            }
          />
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
