/**
 * @name CallStage.tsx
 * @functionality The /call page's stage: the start button before the call; during it Bharosa's latest line large, the orb (listening, thinking, speaking, needs help), her live words, End call and the typed box; a clear failure card when the call cannot go on.
 * @layer app (UI)
 * @see docs/voice-call.md (Call page), docs/decisions.md D64, D68, D72, D83, D109 (1, 2, 8), D118
 */
import { useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { placeholders } from '../../conversation/phrases';
import type { PhraseKey } from '../../domain/outputs';
import type { Lang } from '../../domain/types';
import { EN } from '../../i18n/en';
import { Bi } from '../components/Bi';
import { CheckIcon, MicOffIcon, PhoneIcon, SendIcon, StopIcon } from '../components/Icons';
import { Orb } from '../components/Orb';
import { callOrb } from '../components/orbState';
import { gloss, label } from '../components/text';
import { showsGoAhead } from './callPhase';
import type { CallRoom } from './useCallRoom';
import { BROWSER_PATH } from '../config';
import type { CallStatus } from './useCallStatus';
import { blockerNotice } from './useCallStatus';
import { buttonAccent, buttonOutline, buttonXl, cardHead, controlSide, cx, hint, typedInput, zoneTitle } from '../components/ui';
import { caret, controlsRow, liveWords, questionMain, stage, stageControls } from '../components/stageUi';

/** Bharosa's latest line, with its English gloss only when the line has no slots to fill. */
function LatestLine({ room }: { room: CallRoom }): JSX.Element | null {
  const line = room.view?.lines.filter((l) => l.text.trim() !== '').at(-1);
  if (line === undefined) return null;
  const english = placeholders(EN[line.key]).length === 0 ? gloss(line.key, line.lang) : null;
  return (
    <div aria-live="polite">
      <p className={questionMain} lang={line.lang}>
        {line.text}
      </p>
      {english !== null && <p className={hint}>{english}</p>}
    </div>
  );
}

/** Her words while the recogniser is still hearing them: proof the call hears her in real time (D72). */
function LiveWords({ room }: { room: CallRoom }): JSX.Element | null {
  const last = room.conversation.entries.at(-1);
  if (last === undefined || last.speaker !== 'caller' || last.final) return null;
  return (
    <p className={liveWords} aria-live="polite">
      {last.text}
      <span className={caret} aria-hidden="true" />
    </p>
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
    <form className="flex gap-2" onSubmit={submit}>
      <label htmlFor="call-typed" className="sr-only">
        {label('ui_or_type', lang)}
      </label>
      <input
        id="call-typed"
        className={typedInput}
        type="text"
        autoComplete="off"
        value={text}
        placeholder={label('ui_type_placeholder', lang)}
        onChange={(e) => {
          setText(e.target.value);
        }}
      />
      <button type="submit" className={cx(buttonOutline, 'whitespace-nowrap')} aria-label={label('ui_send', lang)}>
        <SendIcon size={20} />
        <span>{label('ui_send', lang)}</span>
      </button>
    </form>
  );
}

/** The browser read-back card's own go-ahead, sent as if she had said it (D118). */
function GoAhead({ room, lang }: { room: CallRoom; lang: Lang }): JSX.Element {
  return (
    <button
      type="button"
      className={cx(buttonAccent, buttonXl)}
      onClick={() => {
        room.sendText(label('chip_go_ahead', lang));
      }}
    >
      <CheckIcon size={24} />
      <Bi k="chip_go_ahead" lang={lang} />
    </button>
  );
}

/** One sentence, one icon, one big way out; never a retry (D64, D83, D111). */
function FailureCard({ line, lang }: { line: PhraseKey; lang: Lang }): JSX.Element {
  return (
    <div className="flex flex-col items-start gap-4 rounded-lg border border-not bg-not-bg p-6 text-not shadow-stage" role="alert">
      <MicOffIcon size={28} />
      <p className="text-lg font-bold">{label(line, lang)}</p>
      <a className={cx(buttonAccent, buttonXl)} href={BROWSER_PATH}>
        <Bi k="ui_continue_browser" lang={lang} />
      </a>
    </div>
  );
}

function failureLine(room: CallRoom, status: CallStatus | null): PhraseKey | null {
  if (status !== null && !status.ready && (room.phase === 'idle' || room.phase === 'ended')) return blockerNotice(status.blocker ?? 'keys');
  if (room.phase === 'dropped') return 'ui_call_dropped';
  if (room.phase === 'no_agent') return 'ui_call_no_agent';
  if (room.phase === 'error' || room.phase === 'unavailable') return 'ui_call_error';
  return null;
}

/** `status` is null while the server is still being asked: the start button waits, and no failure is shown. */
export function CallStage({ room, status, lang }: { room: CallRoom; status: CallStatus | null; lang: Lang }): JSX.Element {
  const failure = failureLine(room, status);
  const inCall = room.phase === 'connecting' || room.phase === 'live';
  return (
    <section className={stage} aria-labelledby="call-title">
      <div className={cardHead}>
        <h1 id="call-title" className={zoneTitle}>
          <Bi k="ui_call_title" lang={lang} />
        </h1>
      </div>
      {failure !== null ? (
        <FailureCard line={failure} lang={lang} />
      ) : room.phase === 'idle' || room.phase === 'ended' ? (
        <div className="flex flex-col gap-5 py-3">
          <p className="text-xl font-bold max-md:text-lg">{label(room.phase === 'ended' ? 'ui_call_ended' : 'ui_call_intro', lang)}</p>
          <button type="button" className={cx(buttonAccent, buttonXl)} onClick={room.start} disabled={status === null}>
            <PhoneIcon size={24} />
            <Bi k="ui_call_start" lang={lang} />
          </button>
        </div>
      ) : (
        <>
          {/* The call goes on by typing; the card still offers the browser flow as the one way out. */}
          {room.phase === 'live' && !room.micOn && <FailureCard line="ui_call_mic_blocked" lang={lang} />}
          <LatestLine room={room} />
          {showsGoAhead(room.phase, room.view?.state ?? null) && <GoAhead room={room} lang={lang} />}
          <div className={stageControls}>
            <div className={controlsRow}>
              <button type="button" className={cx(controlSide, 'justify-self-start')} onClick={room.end} disabled={!inCall}>
                <StopIcon size={18} />
                <Bi k="ui_call_end" lang={lang} />
              </button>
              <Orb view={callOrb({ phase: room.phase, agent: room.live.agent, micOn: room.micOn })} lang={lang} />
              <span aria-hidden="true" />
            </div>
            <LiveWords room={room} />
            {room.phase === 'live' && <TypedAnswer room={room} lang={lang} />}
          </div>
        </>
      )}
    </section>
  );
}
