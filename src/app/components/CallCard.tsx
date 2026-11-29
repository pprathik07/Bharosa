/**
 * @name CallCard.tsx
 * @functionality Call card: start screen, transcript, try-saying sentences and answer chips.
 * @layer app (UI)
 * @see D32, D33
 */
import { useEffect, useRef } from 'react';
import type { JSX } from 'react';
import { answerChips } from '../../conversation/answerChips';
import type { Lang } from '../../domain/types';
import { LANGUAGE_NAMES, TRY_SAYING } from '../../i18n/samples';
import type { SessionView } from '../hooks/useSession';
import { Bi } from './Bi';
import { CodeIcon, KeyboardIcon, LockIcon, PhoneIcon, ShieldIcon } from './Icons';
import { label } from './text';

interface CallCardProps {
  view: SessionView;
  micAvailable: boolean;
  /** False when this device has no voice for the call's language: replies are then text only. */
  voiceReady: boolean;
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
          <Bi k="ui_mic_unavailable" lang={lang} layout="stack" />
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

function Suggestions({ view, onText }: { view: SessionView; onText: (text: string) => void }): JSX.Element | null {
  if (view.stateName === 'DESCRIBE') {
    return (
      <div className="suggestions">
        <Bi k="ui_try_saying" lang={view.lang} className="suggestions-title" />
        <div className="sample-list">
          {TRY_SAYING.map((sample) => {
            return (
              <button
                key={sample.text}
                type="button"
                className="sample"
                onClick={() => {
                  onText(sample.text);
                }}
              >
                <span className="sample-tag">{sample.tag === 'mixed' ? label('ui_mixed', view.lang) : LANGUAGE_NAMES[sample.tag]}</span>
                <span lang={sample.tag === 'mixed' ? undefined : sample.tag}>{sample.text}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }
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
            <Bi k={key} lang={view.lang} layout="stack" />
          </button>
        ))}
      </div>
    </div>
  );
}

export function CallCard({ view, micAvailable, voiceReady, onStart, onText }: CallCardProps): JSX.Element {
  return (
    <section className="card call-card" aria-labelledby="call-title">
      <div className="card-head">
        <h2 id="call-title" className="zone-title">
          <Bi k="ui_call" lang={view.lang} />
        </h2>
        {view.stateName !== 'GREETING' && (
          <span className="detected">
            {label('ui_detected_lang', view.lang)}: <strong>{LANGUAGE_NAMES[view.lang]}</strong>
          </span>
        )}
      </div>
      {!voiceReady && (
        <p className="notice no-voice" role="status">
          <Bi k="ui_no_voice" lang={view.lang} layout="stack" />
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
