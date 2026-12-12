/**
 * @name factChips.ts
 * @functionality What each "Your facts" chip says: its state as a phrase key (text, never colour alone), its value, and whether it can be reopened.
 * @layer app (UI)
 * @see docs/decisions.md D6, D66 (5)
 */
import type { FactsTableRow, PhraseKey, StateName } from '../../domain/outputs';
import type { FactKey } from '../../domain/types';

export type ChipState = 'empty' | 'asking' | 'heard' | 'confirmed' | 'skipped';

export interface FactChip {
  state: ChipState;
  value: string | null;
  statusKey: PhraseKey;
  canChange: boolean;
}

export interface ChipContext {
  stateName: StateName;
  currentFact: FactKey | null;
  skipped: readonly FactKey[];
}

const STATUS_KEY: Readonly<Record<ChipState, PhraseKey>> = {
  empty: 'ui_chip_missing',
  asking: 'ui_chip_asking',
  heard: 'ui_chip_heard',
  confirmed: 'ui_chip_confirmed',
  skipped: 'ui_status_skipped',
};

export function chipFor(fact: FactKey, row: FactsTableRow | undefined, ctx: ChipContext): FactChip {
  const asking = ctx.stateName === 'CONFIRM_FACT' && ctx.currentFact === fact;
  const confirmed = row?.status === 'confirmed' ? row.confirmed : null;
  // While its own question is open the heard value is hidden, so her answer is never a polite "yes" (D6).
  const heard = !asking && row?.status === 'heard' ? row.heard : null;
  const state: ChipState =
    confirmed !== null ? 'confirmed' : heard !== null ? 'heard' : asking ? 'asking' : ctx.skipped.includes(fact) ? 'skipped' : 'empty';
  return { state, value: confirmed ?? heard, statusKey: STATUS_KEY[state], canChange: state === 'confirmed' && ctx.stateName !== 'CLOSED' };
}

/** Before anything is heard or asked, one helper line stands in for six empty chips. */
export function factsStarted(required: readonly FactKey[], rows: readonly FactsTableRow[], ctx: ChipContext): boolean {
  return required.some((fact) => chipFor(fact, rows.find((r) => r.fact === fact), ctx).state !== 'empty');
}
