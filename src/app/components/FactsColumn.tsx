/**
 * @name FactsColumn.tsx
 * @functionality Your facts as one compact row of six chips: state by text and icon (not yet, asking now, heard, confirmed, skipped); a confirmed chip reopens the fact (browser only). One helper line until anything is heard.
 * @layer app (UI)
 * @see D6, D33, D66 (5)
 */
import type { JSX } from 'react';
import type { FactsTableRow } from '../../domain/outputs';
import type { FactKey } from '../../domain/types';
import { FACT_NAME_KEYS } from '../../i18n/keys';
import type { SessionView } from '../hooks/useSession';
import { Bi } from './Bi';
import type { ChipState, FactChip } from './factChips';
import { chipFor, factsStarted } from './factChips';
import { CheckIcon, EarIcon, MicIcon, MinusIcon, PencilIcon } from './Icons';
import { label } from './text';
import { card, cx, hint, zoneTitle } from './ui';

/** Only what the facts column draws, so the browser flow and the call page share it (D61). */
export type FactsView = Pick<SessionView, 'lang' | 'stateName' | 'currentFact' | 'skipped' | 'rows'>;

interface FactsColumnProps {
  view: FactsView;
  required: readonly FactKey[];
  /** Absent on the call page: there she changes an answer by voice at the read-back. */
  onReopen?: (fact: FactKey) => void;
}

// The state is always written out with an icon; the colours only repeat it (D66 (5)).
const CHIP = 'rounded-md border-[1.5px] text-md';
const CHIP_INNER = 'flex flex-wrap items-baseline gap-x-2 px-3 py-1';
const CHIP_STATE: Readonly<Record<ChipState, string>> = {
  empty: 'border-dashed border-line-strong',
  skipped: 'border-dashed border-line-strong',
  asking: 'border-primary-fill bg-primary-soft',
  heard: 'border-heard bg-heard-bg',
  confirmed: 'border-confirmed bg-confirmed-bg',
};
const STATUS_TEXT: Readonly<Record<ChipState, string>> = {
  empty: 'text-missing',
  skipped: 'text-missing',
  asking: 'text-primary',
  heard: 'text-heard',
  confirmed: 'text-confirmed',
};

function StateIcon({ state }: { state: ChipState }): JSX.Element {
  if (state === 'confirmed') return <CheckIcon size={14} />;
  if (state === 'heard') return <EarIcon size={14} />;
  if (state === 'asking') return <MicIcon size={14} />;
  return <MinusIcon size={14} />;
}

function ChipBody({ fact, chip, row, view }: { fact: FactKey; chip: FactChip; row: FactsTableRow | undefined; view: FactsView }): JSX.Element {
  return (
    <>
      <span className="font-bold">{label(FACT_NAME_KEYS[fact], view.lang)}</span>
      {chip.value !== null && <span className="font-extrabold">{chip.value}</span>}
      {row?.overridden === true && row.heard !== null && row.confirmed !== null && (
        <span className="rounded-sm bg-accent-soft px-1 text-sm font-bold text-may">{label('ui_was_now', view.lang, { before: row.heard, after: row.confirmed })}</span>
      )}
      <span className={cx('inline-flex items-center gap-1 text-sm font-semibold', STATUS_TEXT[chip.state])}>
        <StateIcon state={chip.state} />
        {label(chip.statusKey, view.lang)}
      </span>
    </>
  );
}

function Chip({ fact, row, view, onReopen }: { fact: FactKey; row: FactsTableRow | undefined; view: FactsView; onReopen: ((fact: FactKey) => void) | undefined }): JSX.Element {
  const chip = chipFor(fact, row, view);
  const className = cx(CHIP, CHIP_STATE[chip.state]);
  if (onReopen === undefined || !chip.canChange) {
    return (
      <li className={className} aria-current={chip.state === 'asking' ? 'step' : undefined}>
        <span className={CHIP_INNER}>
          <ChipBody fact={fact} chip={chip} row={row} view={view} />
        </span>
      </li>
    );
  }
  return (
    <li className={className}>
      <button
        type="button"
        className={cx(CHIP_INNER, 'min-h-11 cursor-pointer rounded-[inherit] border-0 bg-transparent text-left text-inherit hover:bg-confirmed-bg')}
        aria-label={`${label('ui_change', view.lang)}: ${label(FACT_NAME_KEYS[fact], view.lang)}, ${chip.value ?? ''}`}
        onClick={() => {
          onReopen(fact);
        }}
      >
        <ChipBody fact={fact} chip={chip} row={row} view={view} />
        <span className="inline-flex items-center gap-1 text-sm font-bold text-primary" aria-hidden="true">
          <PencilIcon size={14} />
          {label('ui_change', view.lang)}
        </span>
      </button>
    </li>
  );
}

/** The facts table as chips: heard vs confirmed, corrections visible, a confirmed chip can be changed. */
export function FactsColumn({ view, required, onReopen }: FactsColumnProps): JSX.Element {
  const extras = view.rows.filter((r) => !required.includes(r.fact) && r.heard !== null);
  const started = factsStarted(required, view.rows, view);
  const anyConfirmed = view.rows.some((r) => r.status === 'confirmed');
  return (
    <section className={cx(card, 'flex flex-col gap-2')} aria-labelledby="facts-title">
      <h2 id="facts-title" className={zoneTitle}>
        <Bi k="ui_facts_title" lang={view.lang} />
      </h2>
      {!started ? (
        <>
          {/* What will be asked, as empty slots: names only, never a value (D109 (8)). */}
          <ul className="flex flex-wrap gap-2" aria-label={label('ui_facts_empty', view.lang)}>
            {required.map((fact) => (
              <li key={fact} className="rounded-md border-[1.5px] border-dashed border-line-strong px-3 py-1 text-md text-muted">
                {label(FACT_NAME_KEYS[fact], view.lang)}
              </li>
            ))}
          </ul>
          <p className={hint}>{label('ui_facts_empty', view.lang)}</p>
        </>
      ) : (
        <>
          <ul className="flex flex-wrap gap-2">
            {required.map((fact) => (
              <Chip key={fact} fact={fact} row={view.rows.find((r) => r.fact === fact)} view={view} onReopen={onReopen} />
            ))}
          </ul>
          {(onReopen === undefined || anyConfirmed) && (
            <p className={hint}>{label(onReopen === undefined ? 'ui_facts_hint_call' : 'ui_facts_hint', view.lang)}</p>
          )}
        </>
      )}
      {extras.length > 0 && (
        <p className={hint}>
          {label('ui_also_heard', view.lang)}: {extras.map((r) => label(FACT_NAME_KEYS[r.fact], view.lang)).join(', ')}
        </p>
      )}
    </section>
  );
}
