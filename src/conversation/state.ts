/**
 * @name state.ts
 * @functionality SessionState shape and the initial state of a call.
 * @layer conversation (pure)
 * @see docs/data-model.md §5
 */
import type { LangCandidate } from './language';
import type { StateName } from '../domain/outputs';
import { emptyFacts } from '../domain/facts';
import type { ExtractedFacts, FactKey, Facts, Lang, SchemeResult } from '../domain/types';

export interface SessionState {
  state: StateName;
  lang: Lang;
  facts: Facts;
  /** What free speech produced, kept after confirmation so the facts table can show heard vs confirmed. */
  heard: ExtractedFacts;
  factQueue: FactKey[];
  currentFact: FactKey | null;
  consecutiveFailures: number;
  helplineOffered: boolean;
  skipped: FactKey[];
  askedMissing: FactKey[];
  results: SchemeResult[] | null;
  closedReason: 'opt_out' | 'finished' | null;
  /** Children count she gave without ages; set only while Bharosa waits for those ages (D42). */
  awaitingAgesFor: number | null;
  /** Child ages asked again once as too close to her age; the same ages said again are kept (D86). */
  doubtedChildAges: readonly number[] | null;
  /** True once results exist: the read-back runs once per call (D45). */
  readbackDone: boolean;
  /** Corrections made at the read-back; after MAX_READBACK_CORRECTIONS the results follow. */
  readbackCorrections: number;
  /** Another script heard in a turn that did not switch the language yet (D58). */
  langCandidate: LangCandidate | null;
}

export function initialState(lang: Lang): SessionState {
  return {
    state: 'GREETING',
    lang,
    facts: emptyFacts(),
    heard: {},
    factQueue: [],
    currentFact: null,
    consecutiveFailures: 0,
    helplineOffered: false,
    skipped: [],
    askedMissing: [],
    results: null,
    closedReason: null,
    awaitingAgesFor: null,
    doubtedChildAges: null,
    readbackDone: false,
    readbackCorrections: 0,
    langCandidate: null,
  };
}
