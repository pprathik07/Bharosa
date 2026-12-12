/**
 * @name events.ts
 * @functionality Events the reducer accepts: start, transcript, recogniser error, reopen a fact, silence.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §1
 */
import type { FactKey } from '../domain/types';
import type { ExtractionResult } from '../extraction/extractor';
import type { SpeechInputError, Transcript } from '../ports/speechInput';

export type SessionEvent =
  | { type: 'SESSION_START' }
  | { type: 'USER_TRANSCRIPT'; transcript: Transcript; extraction?: ExtractionResult }
  | { type: 'USER_ERROR'; error: SpeechInputError }
  /** She asks to change an answer ("Say again", or tapping a fact): that question is asked again (D33). */
  | { type: 'REOPEN_FACT'; fact: FactKey }
  /** Silence after a question: "no correction" at the read-back, an unheard turn elsewhere (D45, D51). */
  | { type: 'NO_REPLY' };
