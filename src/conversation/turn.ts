/**
 * @name turn.ts
 * @functionality The reducer's building blocks: MachineContext, the per-event Turn accumulator, and the shared guards (low confidence, failures, helpline).
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §3, §5
 */
import type { PhraseFn, PhraseKey, PhraseParams, StateName } from '../domain/outputs';
import { requiredFacts } from '../domain/requiredFacts';
import type { FactKey, Scheme } from '../domain/types';
import { FACT_KEYS } from '../domain/types';
import type { Extractor } from '../extraction/extractor';
import type { Lexicon } from '../extraction/lexicon';
import { coveredBy, tokenize, withoutFillers } from '../extraction/lexicon';
import { ASK_KEYS } from '../i18n/keys';
import type { LogEvent } from '../ports/logger';
import type { Transcript } from '../ports/speechInput';
import type { Effect } from './effects';
import { heardEntry } from './factValues';
import { factsTableRows, helplineParams } from './outputs';
import type { SessionState } from './state';

export interface MachineContext {
  schemes: readonly Scheme[];
  extractor: Extractor;
  lexicon: Lexicon;
  phrase: PhraseFn;
  /**
   * Presentation only (D61): 'web' speaks one results summary (D43); 'call' speaks one plain verdict
   * per scheme with no rule IDs (D56) and never speaks a placeholder. Domain and extraction never see it.
   */
  channel: Channel;
}

export type Channel = 'web' | 'call';

export interface Transition {
  state: SessionState;
  effects: Effect[];
}

const LOW_CONFIDENCE_BELOW = 0.6;
const HELPLINE_AFTER_FAILURES = 2;

export type FailureKind = Extract<LogEvent, { type: 'failure' }>['kind'];

// A tiny accumulator keeps each handler readable while the reducer stays pure.
export class Turn {
  state: SessionState;
  readonly effects: Effect[] = [];
  private readonly ctx: MachineContext;

  constructor(state: SessionState, ctx: MachineContext) {
    this.state = state;
    this.ctx = ctx;
  }

  update(patch: Partial<SessionState>): this {
    this.state = { ...this.state, ...patch };
    return this;
  }

  speak(key: PhraseKey, params?: PhraseParams): this {
    this.effects.push({ type: 'SPEAK', line: this.ctx.phrase(key, this.state.lang, params) });
    return this;
  }

  log(event: LogEvent): this {
    this.effects.push({ type: 'LOG', event });
    return this;
  }

  emit(effect: Effect): this {
    this.effects.push(effect);
    return this;
  }

  moveTo(next: StateName): this {
    if (this.state.state !== next) this.log({ type: 'state_change', from: this.state.state, to: next });
    return this.update({ state: next });
  }

  ask(fact: FactKey): this {
    const key = ASK_KEYS[fact];
    if (key === null) throw new Error(`Fact '${fact}' is never asked`);
    return this.speak(key);
  }

  showFacts(): this {
    const shown = shownFacts(this.state, this.ctx.schemes);
    return this.emit({ type: 'SHOW_FACTS', rows: factsTableRows(this.state.facts, this.state.heard, shown, this.state.lang, this.ctx.phrase) });
  }

  succeed(): this {
    return this.update({ consecutiveFailures: 0 });
  }

  /** Logs the failure; returns whether the helpline should be offered now (conversation-flow.md §5). */
  fail(kind: FailureKind): boolean {
    this.log({ type: 'failure', kind });
    const failures = this.state.consecutiveFailures + 1;
    if (failures < HELPLINE_AFTER_FAILURES) {
      this.update({ consecutiveFailures: failures });
      return false;
    }
    this.update({ consecutiveFailures: 0, helplineOffered: true });
    return true;
  }

  get channel(): Channel {
    return this.ctx.channel;
  }

  /** On a call the helpline placeholder is never read aloud (D61); the screen and SMS still show it. */
  offerHelpline(): this {
    if (this.ctx.channel === 'call') this.speak('call_helpline_offer');
    else this.speak('helpline_offer', helplineParams());
    return this.emit({ type: 'SHOW_INPUT_HELP' }).log({ type: 'helpline_offered' });
  }

  outOfScope(): this {
    return this.ctx.channel === 'call' ? this.speak('call_out_of_scope') : this.speak('out_of_scope', helplineParams());
  }

  done(): Transition {
    return { state: this.state, effects: this.effects };
  }
}

export function shownFacts(state: SessionState, schemes: readonly Scheme[]): FactKey[] {
  const required = new Set(requiredFacts(schemes));
  return FACT_KEYS.filter((fact) => required.has(fact) || heardEntry(state.heard, fact) !== null);
}

export function isRepeatRequest(text: string, lexicon: Lexicon): boolean {
  return coveredBy(withoutFillers(tokenize(text), lexicon), lexicon.groups.repeat);
}

export function isLowConfidence(transcript: Transcript): boolean {
  if (transcript.channel !== 'speech') return false;
  if (transcript.text.trim() === '') return true;
  // null or 0 means the engine gave no score, which is not the same as a low one (D7).
  return transcript.confidence !== null && transcript.confidence > 0 && transcript.confidence < LOW_CONFIDENCE_BELOW;
}

export function lowConfidence(turn: Turn): Transition {
  const offer = turn.fail('low_confidence');
  turn.speak('low_confidence');
  if (offer) turn.offerHelpline();
  return turn.done();
}
