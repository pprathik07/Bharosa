/**
 * @name Dock.tsx
 * @functionality The browser flow's stage: only "now" — notices, the open question large, answer chips under it, the "I heard" echo while confirming, the read-back card, then the orb with Stop / Replay, live words and the typed box (docked to the bottom on phones).
 * @layer app (UI)
 * @see D33, D34, D66 (4), D109 (1, 2, 6)
 */
import { useRef, useState } from 'react';
import type { FormEvent, JSX, RefObject } from 'react';
import { expectsNumber } from '../../conversation/answerChips';
import { phrase } from '../../conversation/phrases';
import type { PhraseKey, SpokenLine } from '../../domain/outputs';
import type { FactKey } from '../../domain/types';
import type { Lexicon } from '../../extraction/lexicon';
import { ASK_KEYS, FACT_NAME_KEYS } from '../../i18n/keys';
import type { SessionView } from '../hooks/useSession';
import { Bi } from './Bi';
import { TalkHead } from './CallCard';
import { KeyboardIcon, MicOffIcon, RedoIcon, RestartIcon, SendIcon, SpeakerIcon, StopIcon } from './Icons';
import { Orb } from './Orb';
import { ReadbackCard } from './ReadbackCard';
import { browserOrb } from './orbState';
import { Suggestions } from './Suggestions';
import { glossOf, label } from './text';
import { bi, buttonAccent, buttonOutline, buttonXl, controlSide, cx, hint, noticeError, noticeInfo, noticeWarn, typedInput } from './ui';
import { caret, controlsRow, liveWords, questionMain, stage, stageControls } from './stageUi';

// Lines that report a problem are shown as notices so a failure is never a silent repeat.
const WARNING_KEYS: ReadonlySet<PhraseKey> = new Set<PhraseKey>([
  'reask_value',
  'reask_rephrase',
  'reask_one',
  'reask_monthly',
  'low_confidence',
  'out_of_scope',
  'helpline_offer',
]);

interface DockProps {
  view: SessionView;
  required: readonly FactKey[];
  lexicon: Lexicon;
  micAvailable: boolean;
  voiceReady: boolean;
  aiExtraction: boolean;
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
    <div className="flex flex-col gap-2" role="status">
      {view.failed && (
        <div className={noticeError}>
          <KeyboardIcon size={22} />
          <Bi k="ui_internal_error" lang={view.lang} />
        </div>
      )}
      {view.micBlocked && (
        <div className={noticeInfo}>
          <MicOffIcon size={22} />
          <Bi k="ui_mic_blocked" lang={view.lang} />
        </div>
      )}
      {warnings.map((line, i) => {
        const english = glossOf(line);
        return (
          <div key={`${line.key}-${String(i)}`} className={noticeWarn}>
            <KeyboardIcon size={22} />
            <span className={bi}>
              <span lang={line.lang}>{line.text}</span>
              {english !== null && <span className="gloss">{english}</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Her last answer, echoed compactly while answers are taken; on the read-back and after, it would be stale (D109 (1)). */
function EchoCard({ view, onReopen }: { view: SessionView; onReopen: (fact: FactKey) => void }): JSX.Element | null {
  const echo = view.echo;
  const row = echo === null ? undefined : view.rows.find((r) => r.fact === echo.fact);
  if (view.stateName !== 'CONFIRM_FACT' || echo === null || row?.status !== 'confirmed' || row.confirmed === null) return null;
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border-[1.5px] border-primary-fill bg-primary-soft px-4 py-3 text-ink"
      aria-live="polite"
    >
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="inline-flex flex-wrap items-baseline gap-2 text-md font-bold text-primary [&_.gloss]:text-primary">
          <Bi k="ui_echo_title" lang={view.lang} />
          <span>{label(FACT_NAME_KEYS[echo.fact], view.lang)}</span>
        </span>
        <span className="text-xl font-extrabold [overflow-wrap:anywhere]">{row.confirmed}</span>
        <span className="basis-full text-md text-primary">{label('ui_echo_quote', view.lang, { text: echo.quote })}</span>
        {row.overridden && row.heard !== null && (
          <span className="self-start rounded-sm bg-accent-soft px-2 py-1 font-bold text-may">
            {label('ui_was_now', view.lang, {
              before: row.heard,
              after: row.confirmed,
            })}
          </span>
        )}
      </div>
      <button
        type="button"
        className={buttonOutline}
        onClick={() => {
          onReopen(echo.fact);
        }}
      >
        <RedoIcon size={20} />
        <Bi k="ui_say_again" lang={view.lang} />
      </button>
    </div>
  );
}

function Prompt({ view }: { view: SessionView }): JSX.Element | null {
  const line = currentQuestion(view);
  if (line === null) return null;
  const english = glossOf(line);
  return (
    <div aria-live="polite">
      <p className={questionMain} lang={line.lang}>
        {line.text}
      </p>
      {english !== null && <p className={hint}>{english}</p>}
    </div>
  );
}

interface TypedAnswerProps {
  view: SessionView;
  onText: (text: string) => void;
  draft: string;
  setDraft: (text: string) => void;
  inputRef: RefObject<HTMLInputElement>;
}

function TypedAnswer({ view, onText, draft, setDraft, inputRef }: TypedAnswerProps): JSX.Element {
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (draft.trim() === '') return;
    onText(draft);
    setDraft('');
  };
  return (
    <form
      className={cx('flex gap-2', (view.inputHelp || view.micBlocked) && '[&_input]:border-primary-fill [&_input]:ring-3 [&_input]:ring-primary-soft')}
      onSubmit={submit}
    >
      <label htmlFor="typed-answer" className="sr-only">
        {label('ui_or_type', view.lang)}
      </label>
      <input
        id="typed-answer"
        ref={inputRef}
        className={typedInput}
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
      <button type="submit" className={cx(buttonOutline, 'whitespace-nowrap')} aria-label={label('ui_send', view.lang)}>
        <SendIcon size={20} />
        <span>{label('ui_send', view.lang)}</span>
      </button>
    </form>
  );
}

function Controls({ view, micAvailable, onMic, onStop, onReplay }: Pick<DockProps, 'view' | 'micAvailable' | 'onMic' | 'onStop' | 'onReplay'>): JSX.Element {
  const orb = browserOrb({
    stateName: view.stateName,
    listening: view.listening,
    speaking: view.speaking,
    thinking: view.thinking,
    micUsable: micAvailable && !view.micBlocked,
  });
  const ended = orb.state === 'ended';
  return (
    <div className={controlsRow}>
      <button type="button" className={cx(controlSide, 'justify-self-start')} onClick={onStop} disabled={ended}>
        <StopIcon size={18} />
        <Bi k="ui_stop" lang={view.lang} />
      </button>
      <Orb
        view={orb}
        lang={view.lang}
        disabled={ended || orb.state === 'help'}
        onTap={() => {
          // The mic stays off while Bharosa talks, so it never hears itself (D15).
          if (orb.state !== 'speaking' && orb.state !== 'thinking') onMic();
        }}
      />
      <button type="button" className={cx(controlSide, 'justify-self-end')} onClick={onReplay} disabled={ended || view.prompt.length === 0}>
        <SpeakerIcon size={18} />
        <Bi k="ui_replay" lang={view.lang} />
      </button>
    </div>
  );
}

/** The stage: what is happening now, and every way to answer it, inside the first screen (D109 (1)). */
export function Dock(props: DockProps): JSX.Element | null {
  const { view } = props;
  // The typed draft lives here so the read-back "Change" can start it with the fact's name.
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  if (view.stateName === 'GREETING') return null;
  const prefill = (text: string): void => {
    setDraft(text);
    inputRef.current?.focus();
  };
  const readback = view.stateName === 'READBACK';
  return (
    <section className={stage} aria-labelledby="call-title">
      <TalkHead lang={view.lang} started voiceReady={props.voiceReady} aiExtraction={props.aiExtraction} fallbackUsed={view.fallbackUsed} />
      <Notices view={view} />
      <Prompt view={view} />
      {readback ? (
        <ReadbackCard
          lang={view.lang}
          required={props.required}
          rows={view.rows}
          skipped={view.skipped}
          lexicon={props.lexicon}
          onText={props.onText}
          onPrefill={prefill}
          onReplay={props.onReplay}
        />
      ) : (
        <Suggestions view={view} onText={props.onText} />
      )}
      <EchoCard view={view} onReopen={props.onReopen} />
      <div className={stageControls}>
        <Controls view={view} micAvailable={props.micAvailable} onMic={props.onMic} onStop={props.onStop} onReplay={props.onReplay} />
        {view.interim !== '' && (
          <p className={liveWords} aria-live="polite" lang={view.lang}>
            {view.interim}
            <span className={caret} aria-hidden="true" />
          </p>
        )}
        {view.stateName === 'CLOSED' ? (
          <button type="button" className={cx(buttonAccent, buttonXl)} onClick={props.onStartAgain}>
            <RestartIcon size={22} />
            <Bi k="ui_start_again" lang={view.lang} />
          </button>
        ) : (
          // Typing is the same answer as speaking (rule 6), always one line under the orb.
          <TypedAnswer view={view} onText={props.onText} draft={draft} setDraft={setDraft} inputRef={inputRef} />
        )}
      </div>
    </section>
  );
}
