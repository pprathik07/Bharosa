/**
 * @name progress.ts
 * @functionality How far the call is, for the slim progress bar: which step, and how many deciding facts are settled out of how many. Display only.
 * @layer app (UI)
 * @see docs/decisions.md D89, D109 (4)
 */
import type { FactsTableRow, StateName } from '../../domain/outputs';
import type { FactKey } from '../../domain/types';

export interface Progress {
  /** 0 talk, 1 confirm, 2 results. */
  step: 0 | 1 | 2;
  /** Deciding facts confirmed or skipped so far. */
  settled: number;
  total: number;
  /** How full the bar is, 0 to 100. */
  percent: number;
}

/** A skipped fact is settled too: the call moves past it, and the bar must not stall. */
export function settledFacts(required: readonly FactKey[], rows: readonly FactsTableRow[], skipped: readonly FactKey[]): number {
  return required.filter((fact) => skipped.includes(fact) || rows.some((r) => r.fact === fact && r.status === 'confirmed')).length;
}

export function progressOf(
  state: StateName,
  hasResults: boolean,
  required: readonly FactKey[],
  rows: readonly FactsTableRow[],
  skipped: readonly FactKey[],
): Progress {
  const total = required.length;
  const settled = settledFacts(required, rows, skipped);
  if (hasResults) return { step: 2, settled, total, percent: 100 };
  if (state === 'GREETING' || state === 'DESCRIBE') return { step: 0, settled, total, percent: 0 };
  // A call closed before any result has no open step: the bar shows what was settled.
  const percent = total === 0 ? 0 : Math.round((settled / total) * 100);
  return { step: 1, settled, total, percent };
}
