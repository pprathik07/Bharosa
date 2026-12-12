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
import { CheckIcon, EarIcon, MicIcon, MinusIcon } from './Icons';
import { label } from './text';

/** Only what the facts column draws, so the browser flow and the call page share it (D61). */
export type FactsView = Pick<SessionView, 'lang' | 'stateName' | 'currentFact' | 'skipped' | 'rows'>;

interface FactsColumnProps {
  view: FactsView;
  required: readonly FactKey[];
  /** Absent on the call page: there she changes an answer by voice at the read-back. */
  onReopen?: (fact: FactKey) => void;
}

function StateIcon({ state }: { state: ChipState }): JSX.Element {
  if (state === 'confirmed') return <CheckIcon size={14} />;
  if (state === 'heard') return <EarIcon size={14} />;
  if (state === 'asking') return <MicIcon size={14} />;
  return <MinusIcon size={14} />;
}

function ChipBody({ fact, chip, row, view }: { fact: FactKey; chip: FactChip; row: FactsTableRow | undefined; view: FactsView }): JSX.Element {
  return (
    <>
      <span className="fchip-name">{label(FACT_NAME_KEYS[fact], view.lang)}</span>
      {chip.value !== null && <span className="fchip-value">{chip.value}</span>}
      {row?.overridden === true && row.heard !== null && row.confirmed !== null && (
        <span className="fchip-was">{label('ui_was_now', view.lang, { before: row.heard, after: row.confirmed })}</span>
      )}
      <span className="fchip-status">
        <StateIcon state={chip.state} />
        {label(chip.statusKey, view.lang)}
      </span>
    </>
  );
}

function Chip({ fact, row, view, onReopen }: { fact: FactKey; row: FactsTableRow | undefined; view: FactsView; onReopen: ((fact: FactKey) => void) | undefined }): JSX.Element {
  const chip = chipFor(fact, row, view);
  const className = `fchip fchip-${chip.state}`;
  if (onReopen === undefined || !chip.canChange) {
    return (
      <li className={className} aria-current={chip.state === 'asking' ? 'step' : undefined}>
        <ChipBody fact={fact} chip={chip} row={row} view={view} />
      </li>
    );
  }
  return (
    <li className={className}>
      <button
        type="button"
        className="fchip-button"
        aria-label={`${label('ui_change', view.lang)}: ${label(FACT_NAME_KEYS[fact], view.lang)}, ${chip.value ?? ''}`}
        onClick={() => {
          onReopen(fact);
        }}
      >
        <ChipBody fact={fact} chip={chip} row={row} view={view} />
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
    <section className="card facts-card" aria-labelledby="facts-title">
      <h2 id="facts-title" className="zone-title">
        <Bi k="ui_facts_title" lang={view.lang} />
      </h2>
      {!started ? (
        <p className="hint">{label('ui_facts_empty', view.lang)}</p>
      ) : (
        <>
          <ul className="fchips">
            {required.map((fact) => (
              <Chip key={fact} fact={fact} row={view.rows.find((r) => r.fact === fact)} view={view} onReopen={onReopen} />
            ))}
          </ul>
          {(onReopen === undefined || anyConfirmed) && (
            <p className="hint">{label(onReopen === undefined ? 'ui_facts_hint_call' : 'ui_facts_hint', view.lang)}</p>
          )}
        </>
      )}
      {extras.length > 0 && (
        <p className="hint">
          {label('ui_also_heard', view.lang)}: {extras.map((r) => label(FACT_NAME_KEYS[r.fact], view.lang)).join(', ')}
        </p>
      )}
    </section>
  );
}
