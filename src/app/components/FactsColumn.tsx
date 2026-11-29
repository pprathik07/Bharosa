/**
 * @name FactsColumn.tsx
 * @functionality Your facts: heard vs confirmed cards with status chips; tap a confirmed fact to change it.
 * @layer app (UI)
 * @see D6, D33
 */
import type { JSX } from 'react';
import type { FactsTableRow, PhraseKey } from '../../domain/outputs';
import type { FactKey } from '../../domain/types';
import { FACT_NAME_KEYS } from '../../i18n/keys';
import type { SessionView } from '../hooks/useSession';
import { Bi } from './Bi';
import { CheckIcon, EarIcon, MinusIcon } from './Icons';
import { label } from './text';

interface FactsColumnProps {
  view: SessionView;
  required: readonly FactKey[];
  onReopen: (fact: FactKey) => void;
}

type Chip = 'missing' | 'heard' | 'confirmed';

const CHIP_KEY: Readonly<Record<Chip, PhraseKey>> = {
  missing: 'ui_chip_missing',
  heard: 'ui_chip_heard',
  confirmed: 'ui_chip_confirmed',
};

function StatusChip({ chip, view }: { chip: Chip; view: SessionView }): JSX.Element {
  return (
    <span className={`status status-${chip}`}>
      {chip === 'confirmed' ? <CheckIcon size={14} /> : chip === 'heard' ? <EarIcon size={14} /> : <MinusIcon size={14} />}
      <Bi k={CHIP_KEY[chip]} lang={view.lang} />
    </span>
  );
}

function FactCard({ fact, row, view, onReopen }: { fact: FactKey; row: FactsTableRow | undefined; view: SessionView; onReopen: (fact: FactKey) => void }): JSX.Element {
  const asking = view.stateName === 'CONFIRM_FACT' && view.currentFact === fact;
  const confirmed = row?.status === 'confirmed';
  // While its question is open the heard value is hidden, so the answer is never a polite "yes" (D6).
  const shownHeard = !asking && row?.status === 'heard' ? row.heard : null;
  const chip: Chip = confirmed ? 'confirmed' : shownHeard !== null ? 'heard' : 'missing';
  const value = confirmed ? row.confirmed : shownHeard;
  const canChange = confirmed && view.stateName !== 'CLOSED';

  const body = (
    <>
      <span className="fact-name">
        <Bi k={FACT_NAME_KEYS[fact]} lang={view.lang} layout="stack" />
      </span>
      <span className="fact-side">
        <span className={`fact-value value-${chip}`}>{value ?? '—'}</span>
        {row?.overridden === true && row.heard !== null && row.confirmed !== null && (
          <span className="was-now small">{label('ui_was_now', view.lang, { before: row.heard, after: row.confirmed })}</span>
        )}
        {view.skipped.includes(fact) && !confirmed ? (
          <span className="status status-missing">{label('ui_status_skipped', view.lang)}</span>
        ) : (
          <StatusChip chip={chip} view={view} />
        )}
      </span>
    </>
  );

  const className = `fact${asking ? ' is-asking' : ''}${confirmed ? ' is-confirmed' : ''}`;
  if (!canChange) {
    return (
      <li className={className}>
        <div className="fact-row">{body}</div>
      </li>
    );
  }
  return (
    <li className={className}>
      <button
        type="button"
        className="fact-button"
        aria-label={`${label('ui_change', view.lang)}: ${label(FACT_NAME_KEYS[fact], view.lang)}`}
        onClick={() => {
          onReopen(fact);
        }}
      >
        {body}
      </button>
    </li>
  );
}

/** The facts table as cards: heard vs confirmed, corrections visible, a confirmed row can be changed. */
export function FactsColumn({ view, required, onReopen }: FactsColumnProps): JSX.Element {
  const extras = view.rows.filter((r) => !required.includes(r.fact) && r.heard !== null);
  return (
    <section className="card" aria-labelledby="facts-title">
      <h2 id="facts-title" className="zone-title">
        <Bi k="ui_facts_title" lang={view.lang} />
      </h2>
      <p className="hint">{label('ui_facts_hint', view.lang)}</p>
      <ul className="facts">
        {required.map((fact) => (
          <FactCard key={fact} fact={fact} row={view.rows.find((r) => r.fact === fact)} view={view} onReopen={onReopen} />
        ))}
      </ul>
      {extras.length > 0 && (
        <p className="hint">
          {label('ui_also_heard', view.lang)}: {extras.map((r) => label(FACT_NAME_KEYS[r.fact], view.lang)).join(', ')}
        </p>
      )}
    </section>
  );
}
