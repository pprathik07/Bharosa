/**
 * @name ReadbackCard.tsx
 * @functionality The read-back as one summary card: each confirmed value (a skipped fact says so, never a value), a "Change" that only puts the fact's name in the typed box, "Go ahead" through the same typed path, and "Replay" of the read-back she just heard.
 * @layer app (UI)
 * @see N2, D33, D45, docs/decisions.md D109 (6)
 */
import type { JSX } from 'react';
import type { FactsTableRow } from '../../domain/outputs';
import type { FactKey, Lang } from '../../domain/types';
import type { Lexicon, RevisableFact } from '../../extraction/lexicon';
import { FACT_NAME_KEYS } from '../../i18n/keys';
import { Bi } from './Bi';
import { correctionPrefix } from './correctionPrefix';
import { PencilIcon, SpeakerIcon } from './Icons';
import { label } from './text';
import { buttonAccent, buttonOutline, cx } from './ui';

interface ReadbackCardProps {
  lang: Lang;
  required: readonly FactKey[];
  rows: readonly FactsTableRow[];
  skipped: readonly FactKey[];
  lexicon: Lexicon;
  /** Sends text exactly as if she had typed it; this card never confirms anything itself. */
  onText: (text: string) => void;
  /** Puts the words in the typed box and focuses it; she still types the value and presses Enter. */
  onPrefill: (text: string) => void;
  onReplay: () => void;
}

// Occupation is never asked or read back, so every row here can be corrected by name.
function isRevisable(fact: FactKey): fact is RevisableFact {
  return fact !== 'occupation';
}

function shownValue(fact: FactKey, rows: readonly FactsTableRow[], skipped: readonly FactKey[], lang: Lang): string {
  const confirmed = rows.find((row) => row.fact === fact)?.confirmed ?? null;
  return skipped.includes(fact) || confirmed === null ? label('ui_not_given', lang) : confirmed;
}

export function ReadbackCard({ lang, required, rows, skipped, lexicon, onText, onPrefill, onReplay }: ReadbackCardProps): JSX.Element {
  return (
    <div className="flex flex-col gap-3 rounded-md border-[1.5px] border-primary-fill bg-primary-soft p-4 max-md:p-3">
      <Bi k="ui_facts_title" lang={lang} className="text-md font-bold text-primary [&_.gloss]:text-primary" />
      <ul className="flex flex-col divide-y divide-line">
        {required.filter(isRevisable).map((fact) => {
          const notGiven = skipped.includes(fact) || (rows.find((row) => row.fact === fact)?.confirmed ?? null) === null;
          return (
            <li key={fact} className="flex flex-wrap items-center justify-between gap-x-3 py-1">
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-3">
                <span className="text-md text-muted">{label(FACT_NAME_KEYS[fact], lang)}</span>
                <span className={cx('[overflow-wrap:anywhere]', notGiven ? 'text-md text-muted italic' : 'text-lg font-extrabold')}>{shownValue(fact, rows, skipped, lang)}</span>
              </span>
              <button
                type="button"
                className="inline-flex min-h-11 items-center gap-1 rounded-sm px-2 font-bold text-primary hover:bg-surface"
                onClick={() => {
                  onPrefill(correctionPrefix(fact, lang, lexicon));
                }}
              >
                <PencilIcon size={16} />
                {label('ui_change', lang)}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={buttonAccent}
          onClick={() => {
            onText(label('chip_go_ahead', lang));
          }}
        >
          <Bi k="chip_go_ahead" lang={lang} />
        </button>
        <button type="button" className={buttonOutline} onClick={onReplay}>
          <SpeakerIcon size={20} />
          <Bi k="ui_replay" lang={lang} />
        </button>
      </div>
    </div>
  );
}
