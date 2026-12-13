/**
 * @name ChatStage.tsx
 * @functionality Chat presentation of the same browser session: an open thread of what was said, with the orb, live words and typed box under it. No new reducer path.
 * @layer app (UI)
 * @see docs/decisions.md D111
 */
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import type { SessionView } from '../hooks/useSession';
import { Bi } from './Bi';
import type { HistoryItem } from './History';
import { TalkHead } from './CallCard';
import { KeyboardIcon, RestartIcon, SendIcon, SpeakerIcon, StopIcon } from './Icons';
import { Orb } from './Orb';
import { browserOrb } from './orbState';
import { Suggestions } from './Suggestions';
import { label } from './text';
import { buttonOutline, card, controlSide, cx, noticeError, typedInput } from './ui';
import { caret, controlsRow, liveWords, stageControls } from './stageUi';

interface ChatStageProps {
  view: SessionView;
  history: readonly HistoryItem[];
  micAvailable: boolean;
  voiceReady: boolean;
  aiExtraction: boolean;
  onMic: () => void;
  onText: (text: string) => void;
  onStop: () => void;
  onReplay: () => void;
  onStartAgain: () => void;
}

function Thread({ items, lang }: { items: readonly HistoryItem[]; lang: SessionView['lang'] }): JSX.Element {
  const listRef = useRef<HTMLOListElement | null>(null);
  const last = items.at(-1);
  useEffect(() => {
    const list = listRef.current;
    if (list !== null) list.scrollTop = list.scrollHeight;
  }, [items.length, last?.text]);
  return (
    <ol ref={listRef} className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto" aria-label={label('ui_transcript', lang)}>
      {items.map((item) => (
        <li
          key={item.id}
          className={cx(
            'max-w-[90%] rounded-md px-3 py-2 text-md',
            item.who === 'agent' ? 'self-start bg-surface-2 text-ink' : 'self-end bg-primary-fill text-on-primary',
            !item.final && 'italic opacity-80',
          )}
          lang={item.lang ?? undefined}
        >
          <span className="mb-0.5 block text-sm font-bold opacity-80">{label(item.who === 'agent' ? 'ui_speaker_agent' : 'ui_speaker_user', lang)}</span>
          {item.text}
        </li>
      ))}
    </ol>
  );
}

export function ChatStage({
  view,
  history,
  micAvailable,
  voiceReady,
  aiExtraction,
  onMic,
  onText,
  onStop,
  onReplay,
  onStartAgain,
}: ChatStageProps): JSX.Element {
  const [text, setText] = useState('');
  const ended = view.stateName === 'CLOSED';
  const orb = browserOrb({
    stateName: view.stateName,
    listening: view.listening,
    speaking: view.speaking,
    thinking: view.thinking,
    micUsable: micAvailable && !view.micBlocked,
  });
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const next = text.trim();
    if (next === '') return;
    onText(next);
    setText('');
  };

  return (
    <section className={cx(card, 'flex flex-col gap-3')} aria-labelledby="call-title">
      <TalkHead lang={view.lang} started voiceReady={voiceReady} aiExtraction={aiExtraction} fallbackUsed={view.fallbackUsed} />
      {/* Her live words show once, in the box under the thread, never as a bubble too. */}
      {history.length === 0 ? <p className="text-md text-muted">{label('ui_facts_empty', view.lang)}</p> : <Thread items={history} lang={view.lang} />}
      {/* A failed turn says so here too; the call is never silently stuck (useSession dispatch). */}
      {view.failed && (
        <p className={noticeError} role="status">
          <KeyboardIcon size={22} />
          <Bi k="ui_internal_error" lang={view.lang} />
        </p>
      )}
      {!ended && <Suggestions view={view} onText={onText} />}
      <div className={stageControls}>
        {view.interim.trim() !== '' && (
          <p className={liveWords} aria-live="polite">
            {view.interim}
            <span className={caret} aria-hidden="true" />
          </p>
        )}
        <div className={controlsRow}>
          {ended ? (
            <button type="button" className={controlSide} onClick={onStartAgain}>
              <RestartIcon size={20} />
              <Bi k="ui_start_again" lang={view.lang} />
            </button>
          ) : (
            <button type="button" className={controlSide} onClick={onStop}>
              <StopIcon size={20} />
              <Bi k="ui_stop" lang={view.lang} />
            </button>
          )}
          <Orb
            view={orb}
            lang={view.lang}
            disabled={ended || orb.state === 'help'}
            onTap={
              ended
                ? undefined
                : () => {
                    // As in the Voice view: the mic stays off while Bharosa talks or reads her answer (D15).
                    if (orb.state !== 'speaking' && orb.state !== 'thinking') onMic();
                  }
            }
          />
          <button type="button" className={cx(controlSide, 'justify-self-end')} onClick={onReplay} disabled={view.prompt.length === 0}>
            <SpeakerIcon size={20} />
            <Bi k="ui_replay" lang={view.lang} />
          </button>
        </div>
        {!ended && (
          <form className="flex gap-2" onSubmit={submit}>
            <label htmlFor="chat-typed" className="sr-only">
              {label('ui_or_type', view.lang)}
            </label>
            <input
              id="chat-typed"
              className={typedInput}
              type="text"
              autoComplete="off"
              value={text}
              placeholder={label('ui_type_placeholder', view.lang)}
              onChange={(e) => {
                setText(e.target.value);
              }}
            />
            <button type="submit" className={cx(buttonOutline, 'whitespace-nowrap')} aria-label={label('ui_send', view.lang)}>
              <SendIcon size={20} />
              <span>{label('ui_send', view.lang)}</span>
            </button>
          </form>
        )}
        {view.micBlocked && (
          <p className="flex items-center gap-2 text-md text-muted">
            <KeyboardIcon size={18} />
            <Bi k="ui_mic_blocked" lang={view.lang} />
          </p>
        )}
      </div>
    </section>
  );
}
