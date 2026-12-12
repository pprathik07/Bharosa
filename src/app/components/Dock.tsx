/**
 * @name Dock.tsx
 * @functionality Mic dock: notices, "I heard" echo with Say again, the open question, then the mic as the hero (Stop / Replay beside it), live words, and the typed box on one line under the mic.
 * @layer app (UI)
 * @see D33, D34, D66 (4)
 */
import { useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { expectsNumber } from '../../conversation/answerChips';
import { phrase } from '../../conversation/phrases';
import type { PhraseKey, SpokenLine } from '../../domain/outputs';
import type { FactKey } from '../../domain/types';
import { ASK_KEYS, FACT_NAME_KEYS } from '../../i18n/keys';
import type { SessionView } from '../hooks/useSession';
import { Bi } from './Bi';
import { KeyboardIcon, MicIcon, MicOffIcon, RedoIcon, RestartIcon, SendIcon, SpeakerIcon, StopIcon } from './Icons';
import { glossOf, label } from './text';

// Lines that report a problem are shown as notices so a failure is never a silent repeat.
const WARNING_KEYS: ReadonlySet<PhraseKey> = new Set<PhraseKey>(['reask_value', 'reask_rephrase', 'reask_one', 'reask_monthly', 'low_confidence', 'out_of_scope', 'helpline_offer']);

interface DockProps {
  view: SessionView;
  micAvailable: boolean;
  onMic: () => void;
  onText: (text: string) => void;
  onStop: () => void;
  onReplay: () => void;
  onReopen: (fact: FactKey) => void;
  onStartAgain: () => void;
}

/** The current question: the open fact's question while confirming, otherwise the last thing said. */
function currentQuestion(view: SessionView): SpokenLine | null {
  if (view.stateName === 'CONFIRM_FACT' && view.currentFact !== null) {
    const ask = ASK_KEYS[view.currentFact];
    const asked = [...view.prompt].reverse().find((l) => l.key === ask || l.key === 'ask_missing');
    if (asked !== undefined) return asked;
    if (ask !== null) return phrase(ask, view.lang);
  }
  return [...view.prompt].reverse().find((l) => !WARNING_KEYS.has(l.key)) ?? null;
}

function Notices({ view }: { view: SessionView }): JSX.Element | null {
  const warnings = view.prompt.filter((l) => WARNING_KEYS.has(l.key));
  if (warnings.length === 0 && !view.micBlocked && !view.failed) return null;
  return (
    <div className="notices" role="status">
      {view.failed && (
        <div className="notice notice-error">
          <KeyboardIcon size={22} />
          <Bi k="ui_internal_error" lang={view.lang} />
        </div>
      )}
      {view.micBlocked && (
        <div className="notice notice-info">
          <MicOffIcon size={22} />
          <Bi k="ui_mic_blocked" lang={view.lang} />
        </div>
      )}
      {warnings.map((line, i) => {
        const english = glossOf(line);
        return (
          <div key={`${line.key}-${String(i)}`} className="notice notice-warn">
            <KeyboardIcon size={22} />
            <span className="bi">
              <span className="bi-main" lang={line.lang}>
                {line.text}
              </span>
              {english !== null && <span className="bi-gloss">{english}</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function EchoCard({ view, onReopen }: { view: SessionView; onReopen: (fact: FactKey) => void }): JSX.Element | null {
  const echo = view.echo;
  const row = echo === null ? undefined : view.rows.find((r) => r.fact === echo.fact);
  if (echo === null || row?.status !== 'confirmed' || row.confirmed === null) return null;
  return (
    <div className="echo" aria-live="polite">
      <div className="echo-head">
        <Bi k="ui_echo_title" lang={view.lang} />
        <Bi k={FACT_NAME_KEYS[echo.fact]} lang={view.lang} className="echo-fact" />
      </div>
      {/* Big digits suit numbers; a worded answer is sized down so it still fits one glance. */}
      <p className={row.confirmed.length > 14 ? 'echo-value echo-value-long' : 'echo-value'}>{row.confirmed}</p>
      <p className="echo-quote">{label('ui_echo_quote', view.lang, { text: echo.quote })}</p>
      {row.overridden && row.heard !== null && (
        <p className="was-now">
          {label('ui_was_now', view.lang, { before: row.heard, after: row.confirmed })}
        </p>
      )}
      <div className="echo-actions">
        <button
          type="button"
          className="button-outline"
          onClick={() => {
            onReopen(echo.fact);
          }}
        >
          <RedoIcon size={20} />
          <Bi k="ui_say_again" lang={view.lang} />
        </button>
        <span className="echo-hint">{label('ui_echo_hint', view.lang)}</span>
      </div>
    </div>
  );
}

function Prompt({ view }: { view: SessionView }): JSX.Element | null {
  const line = currentQuestion(view);
  if (line === null) return null;
  const english = glossOf(line);
  return (
    <div className="prompt" aria-live="polite">
      <p className="prompt-main" lang={line.lang}>
        {line.text}
      </p>
      {english !== null && <p className="prompt-gloss">{english}</p>}
    </div>
  );
}

function TypedAnswer({ view, onText }: { view: SessionView; onText: (text: string) => void }): JSX.Element {
  const [draft, setDraft] = useState('');
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (draft.trim() === '') return;
    onText(draft);
    setDraft('');
  };
  return (
    <form className={view.inputHelp || view.micBlocked ? 'typed typed-highlight' : 'typed'} onSubmit={submit}>
      <label htmlFor="typed-answer" className="sr-only">
        {label('ui_or_type', view.lang)}
      </label>
      <input
        id="typed-answer"
        type="text"
        autoComplete="off"
        inputMode={expectsNumber(view.currentFact) ? 'numeric' : 'text'}
        placeholder={`${label('ui_type_placeholder', view.lang)}${view.lang === 'en' ? '' : ` / ${label('ui_type_placeholder', 'en')}`}`}
        lang={view.lang}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
        }}
      />
      <button type="submit" className="button-outline send" aria-label={label('ui_send', view.lang)}>
        <SendIcon size={20} />
        <span className="send-word">{label('ui_send', view.lang)}</span>
      </button>
    </form>
  );
}

type MicMode = 'idle' | 'listening' | 'speaking' | 'off' | 'ended';

function micMode(view: SessionView, micAvailable: boolean): MicMode {
  if (view.stateName === 'CLOSED') return 'ended';
  if (view.micBlocked || !micAvailable) return 'off';
  if (view.listening) return 'listening';
  if (view.speaking) return 'speaking';
  return 'idle';
}

const MIC_LABEL: Readonly<Record<MicMode, PhraseKey>> = {
  idle: 'ui_mic_tap',
  listening: 'ui_mic_listening',
  speaking: 'ui_speaking',
  off: 'ui_mic_off',
  ended: 'ui_end_title',
};

function Controls({ view, micAvailable, onMic, onStop, onReplay }: Omit<DockProps, 'onText' | 'onReopen' | 'onStartAgain'>): JSX.Element {
  const mode = micMode(view, micAvailable);
  const ended = mode === 'ended';
  return (
    <div className="controls">
      <button type="button" className="control-side" onClick={onStop} disabled={ended}>
        <StopIcon size={18} />
        <Bi k="ui_stop" lang={view.lang} />
      </button>
      <div className="mic-wrap">
        <button
          type="button"
          className={`mic mic-${mode}`}
          aria-label={label(MIC_LABEL[mode], view.lang)}
          aria-pressed={mode === 'listening'}
          disabled={ended || mode === 'off'}
          onClick={() => {
            // The mic stays off while Bharosa talks, so it never hears itself (D15).
            if (mode !== 'speaking') onMic();
          }}
        >
          {mode === 'speaking' ? (
            <span className="wave" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
          ) : mode === 'off' || mode === 'ended' ? (
            <MicOffIcon size={32} />
          ) : (
            <MicIcon size={32} />
          )}
        </button>
        <Bi k={MIC_LABEL[mode]} lang={view.lang} className="mic-label" />
      </div>
      <button type="button" className="control-side" onClick={onReplay} disabled={ended || view.prompt.length === 0}>
        <SpeakerIcon size={18} />
        <Bi k="ui_replay" lang={view.lang} />
      </button>
    </div>
  );
}

/** The bottom dock: what went wrong, what she just said, the open question, and the ways to answer. */
export function Dock(props: DockProps): JSX.Element | null {
  const { view } = props;
  if (view.stateName === 'GREETING') return null;
  return (
    <section className="card dock">
      <Notices view={view} />
      <EchoCard view={view} onReopen={props.onReopen} />
      <Prompt view={view} />
      <Controls view={view} micAvailable={props.micAvailable} onMic={props.onMic} onStop={props.onStop} onReplay={props.onReplay} />
      {view.interim !== '' && (
        <p className="live" aria-live="polite" lang={view.lang}>
          {view.interim}
          <span className="live-caret" aria-hidden="true" />
        </p>
      )}
      {view.stateName === 'CLOSED' ? (
        <button type="button" className="button-accent button-xl" onClick={props.onStartAgain}>
          <RestartIcon size={22} />
          <Bi k="ui_start_again" lang={view.lang} />
        </button>
      ) : (
        // Typing is the same answer as speaking (rule 6), one line under the mic.
        <TypedAnswer view={view} onText={props.onText} />
      )}
    </section>
  );
}
