/**
 * @name logger.ts
 * @functionality Logger port and LogEvent: no field can hold a fact value, name or transcript.
 * @layer ports (interfaces)
 * @see D9
 */
import type { StateName } from '../domain/outputs';
import type { DataStatus, FactKey, FactStatus, Lang, RuleOutcome, SchemeOutcome } from '../domain/types';

// No variant has a field that could carry a fact value, a name, a number or a transcript (D9).
export type LogEvent =
  | { type: 'state_change'; from: StateName; to: StateName }
  | { type: 'fact_status'; fact: FactKey; status: FactStatus }
  | { type: 'fact_overridden'; fact: FactKey }
  | { type: 'rule_decision'; schemeId: string; ruleId: string; outcome: RuleOutcome }
  | { type: 'scheme_result'; schemeId: string; outcome: SchemeOutcome }
  | { type: 'failure'; kind: 'low_confidence' | 'invalid_answer' | 'out_of_scope' }
  | { type: 'helpline_offered' }
  | { type: 'opt_out' }
  | { type: 'language'; lang: Lang }
  | { type: 'data_status'; schemeId: string; status: DataStatus }
  | { type: 'sms_truncated' };

export interface Logger {
  log(e: LogEvent): void;
  events(): readonly LogEvent[];
}
