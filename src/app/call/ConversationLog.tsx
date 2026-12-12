/**
 * @name ConversationLog.tsx
 * @functionality The call as a two-person conversation, in the browser flow's own transcript style: Bharosa's lines and her words, hers greyed while still being heard.
 * @layer app (UI)
 * @see docs/voice-call.md (Call page), docs/decisions.md D78
 */
import { useEffect, useRef } from 'react';
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import { Bi } from '../components/Bi';
import { label } from '../components/text';
import type { Conversation } from './conversation';

export function ConversationLog({ conversation, lang }: { conversation: Conversation; lang: Lang }): JSX.Element {
  const endRef = useRef<HTMLLIElement | null>(null);
  const last = conversation.entries.at(-1);
  // Follows the newest words, including her words growing while she speaks.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [conversation.added, last?.text]);
  if (conversation.entries.length === 0) return <p className="hint">{label('ui_call_heard_empty', lang)}</p>;
  return (
    <ol className="transcript" aria-label={label('ui_transcript', lang)} aria-live="polite">
      {conversation.entries.map((entry) => (
        <li key={entry.id} className={entry.speaker === 'bharosa' ? 'turn turn-agent' : 'turn turn-user'}>
          <span className="turn-who">
            <Bi k={entry.speaker === 'bharosa' ? 'ui_speaker_agent' : 'ui_speaker_user'} lang={lang} />
          </span>
          <span className={entry.final ? 'bubble' : 'bubble is-interim'} lang={entry.lang ?? undefined}>
            {entry.text}
          </span>
        </li>
      ))}
      <li ref={endRef} aria-hidden="true" className="transcript-end" />
    </ol>
  );
}
