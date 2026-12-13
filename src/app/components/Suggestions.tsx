/**
 * @name Suggestions.tsx
 * @functionality What she can say right under the question: two try-saying cards (more on request) while she describes, then value-carrying answer chips.
 * @layer app (UI)
 * @see D32, D66 (7), D109 (1)
 */
import { useState } from 'react';
import type { JSX } from 'react';
import { answerChips } from '../../conversation/answerChips';
import type { Lang } from '../../domain/types';
import type { SampleSentence } from '../../i18n/samples';
import { LANGUAGE_NAMES } from '../../i18n/samples';
import type { SessionView } from '../hooks/useSession';
import { Bi } from './Bi';
import { label } from './text';
import { trySayingCards } from './trySaying';
import { buttonLink, chip, cx } from './ui';

const wrap = 'flex flex-col gap-2 transition-opacity';
const title = 'text-md text-muted';

type View = Pick<SessionView, 'lang' | 'stateName' | 'currentFact' | 'entries'>;

function SampleCard({ sample, lang, onText }: { sample: SampleSentence; lang: Lang; onText: (text: string) => void }): JSX.Element {
  return (
    <button
      type="button"
      className="flex min-h-12 w-full flex-wrap items-center gap-2 rounded-sm border-[1.5px] border-primary-fill bg-surface px-3 py-2 text-left text-body [overflow-wrap:anywhere] hover:bg-primary-soft"
      onClick={() => {
        onText(sample.text);
      }}
    >
      <span className="flex-none rounded-[6px] bg-primary-soft px-2 py-1 text-sm font-bold text-primary">{sample.tag === 'mixed' ? label('ui_mixed', lang) : LANGUAGE_NAMES[sample.tag]}</span>
      <span lang={sample.tag === 'mixed' ? undefined : sample.tag}>{sample.text}</span>
    </button>
  );
}

/** Two sentences to copy, the rest on request; they step back once she has spoken (D66 (7)). */
function TrySaying({ view, onText }: { view: View; onText: (text: string) => void }): JSX.Element {
  const [showMore, setShowMore] = useState(false);
  const { first, more } = trySayingCards(view.lang);
  const spoken = view.entries.some((entry) => entry.who === 'user');
  return (
    <div className={cx(wrap, spoken && 'opacity-60 focus-within:opacity-100 hover:opacity-100')}>
      <Bi k="ui_try_saying" lang={view.lang} className={title} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        {(showMore ? [...first, ...more] : first).map((sample) => (
          <SampleCard key={sample.text} sample={sample} lang={view.lang} onText={onText} />
        ))}
      </div>
      {!showMore && more.length > 0 && (
        <button
          type="button"
          className={cx(buttonLink, 'self-start')}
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

export function Suggestions({ view, onText }: { view: View; onText: (text: string) => void }): JSX.Element | null {
  if (view.stateName === 'DESCRIBE') return <TrySaying view={view} onText={onText} />;
  const chips = answerChips(view.stateName, view.currentFact);
  if (chips.length === 0) return null;
  return (
    <div className={wrap}>
      <Bi k="ui_say_or_tap" lang={view.lang} className={title} />
      <div className="flex flex-wrap gap-2">
        {chips.map((key) => (
          <button
            key={key}
            type="button"
            className={chip}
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
