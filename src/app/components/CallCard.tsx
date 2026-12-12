/**
 * @name CallCard.tsx
 * @functionality Talk card: AI disclosure, start screen, transcript, two try-saying cards with more on request, and answer chips.
 * @layer app (UI)
 * @see D24, D32, D33, D66 (2, 4, 7)
 */
import { useEffect, useRef, useState } from 'react';
import type { JSX } from 'react';
import { answerChips } from '../../conversation/answerChips';
import type { Lang } from '../../domain/types';
import type { SampleSentence } from '../../i18n/samples';
import { LANGUAGE_NAMES } from '../../i18n/samples';
import type { SessionView } from '../hooks/useSession';
import { Bi } from './Bi';
import { CodeIcon, KeyboardIcon, LockIcon, PhoneIcon, ShieldIcon } from './Icons';
import { label } from './text';
import { trySayingCards } from './trySaying';

interface CallCardProps {
  view: SessionView;
  micAvailable: boolean;
  /** False when this device has no voice for the call's language: replies are then text only. */
  voiceReady: boolean;
  aiExtraction: boolean;
  fallbackUsed: boolean;
  onStart: () => void;
  onText: (text: string) => void;
}

function StartState({ lang, micAvailable, onStart }: { lang: Lang; micAvailable: boolean; onStart: () => void }): JSX.Element {
  return (
    <div className="start">
      <h1 className="start-title">{label('ui_landing_title', lang)}</h1>
      <button type="button" className="button-accent button-xl" onClick={onStart}>
        <PhoneIcon size={24} />
        <Bi k="ui_start_call" lang={lang} />
      </button>
      {!micAvailable && (
        <p className="notice notice-info">
          <Bi k="ui_mic_unavailable" lang={lang} />
        </p>
      )}
      <ul className="promises">
        <li>
          <CodeIcon size={20} />
          <span>{label('ui_landing_rules', lang)}</span>
        </li>
        <li>
          <ShieldIcon size={20} />
          <span>{label('ui_landing_confirm', lang)}</span>
        </li>
        <li>
          <KeyboardIcon size={20} />
          <span>{label('ui_landing_typing', lang)}</span>
        </li>
        <li>
          <LockIcon size={20} />
          <span>{label('ui_landing_privacy', lang)}</span>
        </li>
      </ul>
    </div>
  );
}

function Transcript({ view }: { view: SessionView }): JSX.Element {
  const endRef = useRef<HTMLLIElement | null>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [view.entries.length]);
  return (
    <ol className="transcript" aria-label={label('ui_transcript', view.lang)}>
      {view.entries.map((entry) => (
        <li key={entry.id} className={`turn turn-${entry.who}`}>
          <span className="turn-who">
            <Bi k={entry.who === 'agent' ? 'ui_speaker_agent' : 'ui_speaker_user'} lang={view.lang} />
          </span>
          <span className="bubble" lang={entry.lang}>
            {entry.text}
          </span>
        </li>
      ))}
      <li ref={endRef} aria-hidden="true" className="transcript-end" />
    </ol>
  );
}

function SampleCard({ sample, lang, onText }: { sample: SampleSentence; lang: Lang; onText: (text: string) => void }): JSX.Element {
  return (
    <button
      type="button"
      className="sample"
      onClick={() => {
        onText(sample.text);
      }}
    >
      <span className="sample-tag">{sample.tag === 'mixed' ? label('ui_mixed', lang) : LANGUAGE_NAMES[sample.tag]}</span>
      <span lang={sample.tag === 'mixed' ? undefined : sample.tag}>{sample.text}</span>
    </button>
  );
}

/** Two sentences to copy, the rest on request; they step back once she has spoken (D66 (7)). */
function TrySaying({ view, onText }: { view: SessionView; onText: (text: string) => void }): JSX.Element {
  const [showMore, setShowMore] = useState(false);
  const { first, more } = trySayingCards(view.lang);
  const spoken = view.entries.some((entry) => entry.who === 'user');
  return (
    <div className={spoken ? 'suggestions is-faded' : 'suggestions'}>
      <Bi k="ui_try_saying" lang={view.lang} className="suggestions-title" />
      <div className="sample-list">
        {(showMore ? [...first, ...more] : first).map((sample) => (
          <SampleCard key={sample.text} sample={sample} lang={view.lang} onText={onText} />
        ))}
      </div>
      {!showMore && more.length > 0 && (
        <button
          type="button"
          className="button-link more-examples"
          onClick={() => {
            setShowMore(true);
          }}
        >
          {label('ui_more_examples', view.lang)}
        </button>
      )}
    </div>
  );
}

function Suggestions({ view, onText }: { view: SessionView; onText: (text: string) => void }): JSX.Element | null {
  if (view.stateName === 'DESCRIBE') return <TrySaying view={view} onText={onText} />;
  const chips = answerChips(view.stateName, view.currentFact);
  if (chips.length === 0) return null;
  return (
    <div className="suggestions">
      <Bi k="ui_say_or_tap" lang={view.lang} className="suggestions-title" />
      <div className="chips">
        {chips.map((key) => (
          <button
            key={key}
            type="button"
            className="chip"
            onClick={() => {
              onText(label(key, view.lang));
            }}
          >
            <Bi k={key} lang={view.lang} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Who is talking, said up front (D24): an AI assistant, and the AI chip only when extraction is on. */
function AiLine({ lang, aiExtraction, fallbackUsed }: { lang: Lang; aiExtraction: boolean; fallbackUsed: boolean }): JSX.Element {
  return (
    <p className="ai-line">
      <span className="ai-tag">{label('ui_ai_tag', lang)}</span>
      <Bi k="ui_ai_disclosure" lang={lang} />
      {aiExtraction && <span className="pill pill-quiet">{label('ui_ai_first_sentence', lang)}</span>}
      {fallbackUsed && <span className="pill pill-quiet">{label('ui_fallback_used', lang)}</span>}
    </p>
  );
}

export function CallCard({ view, micAvailable, voiceReady, aiExtraction, fallbackUsed, onStart, onText }: CallCardProps): JSX.Element {
  return (
    <section className="card call-card" aria-labelledby="call-title">
      <div className="card-head">
        <h2 id="call-title" className="zone-title">
          <Bi k="ui_talk_title" lang={view.lang} />
        </h2>
        {view.stateName !== 'GREETING' && (
          <span className="detected">
            {label('ui_detected_lang', view.lang)}: <strong>{LANGUAGE_NAMES[view.lang]}</strong>
          </span>
        )}
      </div>
      <AiLine lang={view.lang} aiExtraction={aiExtraction} fallbackUsed={fallbackUsed} />
      {!voiceReady && (
        <p className="notice no-voice" role="status">
          <Bi k="ui_no_voice" lang={view.lang} />
        </p>
      )}
      {view.stateName === 'GREETING' ? (
        <StartState lang={view.lang} micAvailable={micAvailable} onStart={onStart} />
      ) : (
        <>
          <Transcript view={view} />
          <Suggestions view={view} onText={onText} />
        </>
      )}
    </section>
  );
}
