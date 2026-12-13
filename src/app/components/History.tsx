/**
 * @name History.tsx
 * @functionality The collapsed "Call transcript" drawer under the stage: what Bharosa and she said, in order, hers greyed while still being heard. Memory only.
 * @layer app (UI)
 * @see docs/decisions.md D78, D109 (3)
 */
import { useEffect, useRef } from 'react';
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import { Bi } from './Bi';
import { ChevronIcon } from './Icons';
import { label } from './text';
import { card, cx, disclosureSummary, pillQuiet } from './ui';

export interface HistoryItem {
  id: string;
  who: 'agent' | 'user';
  text: string;
  /** Bharosa's line's language; null for her words, shown as heard. */
  lang: Lang | null;
  /** False while the recogniser is still hearing this part of her turn. */
  final: boolean;
}

export function History({ items, lang }: { items: readonly HistoryItem[]; lang: Lang }): JSX.Element | null {
  const listRef = useRef<HTMLOListElement | null>(null);
  const last = items.at(-1);
  // Follows the newest words inside the drawer only; the page itself never jumps.
  useEffect(() => {
    const list = listRef.current;
    if (list !== null) list.scrollTop = list.scrollHeight;
  }, [items.length, last?.text]);
  if (items.length === 0) return null;
  return (
    <details className={cx(card, 'group py-0')}>
      <summary className={disclosureSummary}>
        <ChevronIcon size={18} />
        <Bi k="ui_transcript" lang={lang} />
        <span className={pillQuiet}>{items.length}</span>
      </summary>
      <ol ref={listRef} className="grid max-h-[40vh] gap-2 overflow-y-auto pb-3" aria-label={label('ui_transcript', lang)}>
        {items.map((item) => (
          <li key={item.id} className="grid grid-cols-[6em_minmax(0,1fr)] gap-3 text-md max-md:grid-cols-1 max-md:gap-0">
            <span className={cx('font-bold', item.who === 'agent' ? 'text-muted' : 'text-primary')}>{label(item.who === 'agent' ? 'ui_speaker_agent' : 'ui_speaker_user', lang)}</span>
            <span className={item.final ? undefined : 'text-muted italic'} lang={item.lang ?? undefined}>
              {item.text}
            </span>
          </li>
        ))}
      </ol>
    </details>
  );
}
