/**
 * @name effects.ts
 * @functionality Effects the reducer returns for the UI to run: speak, show, log, stop listening.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §1
 */
import type { FactsTableRow, ResultCard, SmsPreview, SpokenLine } from '../domain/outputs';
import type { LogEvent } from '../ports/logger';

export type Effect =
  | { type: 'SPEAK'; line: SpokenLine }
  | { type: 'SHOW_FACTS'; rows: FactsTableRow[] }
  | { type: 'SHOW_RESULTS'; cards: ResultCard[] }
  | { type: 'SHOW_SMS'; preview: SmsPreview }
  | { type: 'SHOW_INPUT_HELP' }
  | { type: 'LOG'; event: LogEvent }
  | { type: 'STOP_LISTENING' };
