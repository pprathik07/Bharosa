/**
 * @name machine.ts
 * @functionality The conversation reducer: (state, event) to { state, effects }, with guards, confirmation and results.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md
 */
import type { PhraseFn, PhraseKey, PhraseParams, StateName } from '../domain/outputs';
import { CONFIRMATION_ORDER, DERIVED_SOURCE, requiredFacts } from '../domain/requiredFacts';
import { evaluateAll } from '../domain/rules';
import type { FactKey, Scheme, SchemeResult } from '../domain/types';
import { FACT_KEYS } from '../domain/types';
import type { Extractor } from '../extraction/extractor';
import type { Lexicon } from '../extraction/lexicon';
import { ASK_KEYS, FACT_NAME_KEYS } from '../i18n/keys';
import { containsPhrase, coveredBy, tokenize, withoutFillers } from '../extraction/lexicon';
import type { LogEvent } from '../ports/logger';
import type { SpeechInputError, Transcript } from '../ports/speechInput';
import type { FactEntry } from './factValues';
import { contradicts, displayValue, heardEntry, storeConfirmed, storeHeard } from './factValues';
import { detectRevision } from './revision';
import { isBareReply, parseAnswer } from './confirmAnswer';
import type { Effect } from './effects';
import type { SessionEvent } from './events';
import { detectLanguage } from './language';
import { isOptOut } from './optOut';
import { factsTableRows, helplineParams, resultCards, spokenResults } from './outputs';
import { buildSmsPreview } from './sms';
import type { SessionState } from './state';

export interface MachineContext {
  schemes: readonly Scheme[];
  extractor: Extractor;
  lexicon: Lexicon;
  phrase: PhraseFn;
}

export interface Transition {
  state: SessionState;
  effects: Effect[];
}

const LOW_CONFIDENCE_BELOW = 0.6;
const HELPLINE_AFTER_FAILURES = 2;


type FailureKind = Extract<LogEvent, { type: 'failure' }>['kind'];

// A tiny accumulator keeps each handler readable while the reducer stays pure.
class Turn {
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

  offerHelpline(): this {
    return this.speak('helpline_offer', helplineParams()).emit({ type: 'SHOW_INPUT_HELP' }).log({ type: 'helpline_offered' });
  }

  done(): Transition {
    return { state: this.state, effects: this.effects };
  }
}

function shownFacts(state: SessionState, schemes: readonly Scheme[]): FactKey[] {
  const required = new Set(requiredFacts(schemes));
  return FACT_KEYS.filter((fact) => required.has(fact) || heardEntry(state.heard, fact) !== null);
}

function isRepeatRequest(text: string, lexicon: Lexicon): boolean {
  return coveredBy(withoutFillers(tokenize(text), lexicon), lexicon.groups.repeat);
}

function isLowConfidence(transcript: Transcript): boolean {
  if (transcript.channel !== 'speech') return false;
  if (transcript.text.trim() === '') return true;
  // null or 0 means the engine gave no score, which is not the same as a low one (D7).
  return transcript.confidence !== null && transcript.confidence > 0 && transcript.confidence < LOW_CONFIDENCE_BELOW;
}

function lowConfidence(turn: Turn): Transition {
  const offer = turn.fail('low_confidence');
  turn.speak('low_confidence');
  if (offer) turn.offerHelpline();
  return turn.done();
}

function optOut(turn: Turn, text: string): Transition {
  const lang = detectLanguage(text, turn.state.lang);
  if (lang !== turn.state.lang) turn.log({ type: 'language', lang });
  return turn
    .update({ lang })
    .log({ type: 'opt_out' })
    .speak('opt_out_ack')
    .emit({ type: 'STOP_LISTENING' })
    .moveTo('CLOSED')
    .update({ closedReason: 'opt_out', factQueue: [], currentFact: null })
    .done();
}

function firstUnaskedMissing(results: readonly SchemeResult[], askedMissing: readonly FactKey[]): { fact: FactKey; schemeId: string } | null {
  for (const fact of CONFIRMATION_ORDER) {
    if (askedMissing.includes(fact)) continue;
    const result = results.find((r) => r.missingFacts.some((derived) => DERIVED_SOURCE[derived] === fact));
    if (result !== undefined) return { fact, schemeId: result.schemeId };
  }
  return null;
}

function speakResults(turn: Turn, ctx: MachineContext, results: readonly SchemeResult[]): Turn {
  const cards = resultCards(results, ctx.schemes, turn.state.facts, turn.state.lang, ctx.phrase);
  turn.emit({ type: 'SHOW_RESULTS', cards });
  for (const line of spokenResults(cards, turn.state.lang, ctx.phrase)) turn.emit({ type: 'SPEAK', line });
  return turn;
}

function evaluate(turn: Turn, ctx: MachineContext): Transition {
  const results = evaluateAll(ctx.schemes, turn.state.facts);
  for (const result of results) {
    const scheme = ctx.schemes.find((s) => s.id === result.schemeId);
    for (const rule of result.ruleResults) turn.log({ type: 'rule_decision', schemeId: result.schemeId, ruleId: rule.ruleId, outcome: rule.outcome });
    turn.log({ type: 'scheme_result', schemeId: result.schemeId, outcome: result.outcome });
    if (scheme !== undefined) turn.log({ type: 'data_status', schemeId: scheme.id, status: scheme.status });
  }
  turn.update({ results, factQueue: [], currentFact: null });
  speakResults(turn, ctx, results);

  const missing = firstUnaskedMissing(results, turn.state.askedMissing);
  if (missing !== null) {
    const scheme = ctx.schemes.find((s) => s.id === missing.schemeId);
    const schemeName = scheme === undefined ? missing.schemeId : (scheme.name[turn.state.lang] ?? scheme.name.en);
    const factName = ctx.phrase(FACT_NAME_KEYS[missing.fact], turn.state.lang).text;
    return turn
      .speak('ask_missing', { schemeName, factName })
      .update({ askedMissing: [...turn.state.askedMissing, missing.fact], factQueue: [missing.fact], currentFact: missing.fact })
      .moveTo('CONFIRM_FACT')
      .done();
  }
  return turn.moveTo('RESULTS').moveTo('SMS_OFFER').speak('sms_offer').done();
}

function advance(turn: Turn, ctx: MachineContext): Transition {
  const queue = turn.state.factQueue.slice(1);
  const next = queue[0];
  if (next === undefined) return evaluate(turn.update({ factQueue: [] }), ctx);
  return turn.update({ factQueue: queue, currentFact: next }).ask(next).done();
}

function describe(turn: Turn, ctx: MachineContext, transcript: Transcript, event: Extract<SessionEvent, { type: 'USER_TRANSCRIPT' }>): Transition {
  const extraction = event.extraction ?? ctx.extractor.extract(transcript.text, turn.state.lang);
  if (Object.keys(extraction.facts).length === 0 && !extraction.schemeKeywordFound) {
    const offer = turn.fail('out_of_scope');
    turn.speak('out_of_scope', helplineParams());
    if (offer) turn.offerHelpline();
    return turn.done();
  }

  const source = transcript.channel === 'typed' ? 'typed' : 'speech';
  let facts = turn.state.facts;
  for (const fact of FACT_KEYS) {
    const entry = heardEntry(extraction.facts, fact);
    if (entry === null) continue;
    facts = storeHeard(facts, entry, source);
    turn.log({ type: 'fact_status', fact, status: 'heard' });
  }
  const queue = requiredFacts(ctx.schemes);
  turn.update({ facts, heard: extraction.facts, factQueue: queue, currentFact: queue[0] ?? null }).succeed().showFacts();
  const first = queue[0];
  if (first === undefined) return evaluate(turn, ctx);
  return turn.moveTo('CONFIRM_FACT').ask(first).done();
}

/** Stores a value she revised by voice and says so; returns false when the text was not a revision. */
function applyRevision(turn: Turn, ctx: MachineContext, text: string): boolean {
  const revision = detectRevision(text, turn.state.currentFact, requiredFacts(ctx.schemes), ctx.lexicon);
  if (revision === null) return false;
  const entry: FactEntry = revision;
  turn
    .update({
      facts: storeConfirmed(turn.state.facts, entry),
      factQueue: turn.state.factQueue.filter((f) => f !== entry.fact || f === turn.state.currentFact),
      skipped: turn.state.skipped.filter((f) => f !== entry.fact),
    })
    .log({ type: 'fact_status', fact: entry.fact, status: 'confirmed' })
    .succeed()
    .showFacts()
    .speak('revised_ack', { factName: ctx.phrase(FACT_NAME_KEYS[entry.fact], turn.state.lang).text, value: displayValue(entry, turn.state.lang, ctx.phrase) });
  return true;
}

/** The follow-up for children's ages: all of them, the one child's, or only the ones still missing. */
function askAges(turn: Turn, count: number, given: number): Turn {
  if (given > 0) return turn.speak('reask_child_ages_rest', { remaining: String(count - given) });
  return count === 1 ? turn.speak('reask_child_age_one') : turn.speak('reask_child_ages', { count: String(count) });
}

function confirm(turn: Turn, ctx: MachineContext, transcript: Transcript): Transition {
  const text = transcript.text;
  const fact = turn.state.currentFact;
  if (fact === null) return evaluate(turn, ctx);
  // "Actually, change my age to 40" while another question is open: update that fact, then ask this one again.
  if (applyRevision(turn, ctx, text)) return turn.ask(fact).done();
  const children = turn.state.facts.children;
  const awaiting = turn.state.awaitingAgesFor;
  const heardAges = children.status === 'heard' ? children.value.ages : [];
  const known = awaiting !== null ? { count: awaiting, ages: heardAges, askedForAges: true } : children.status === 'heard' ? { count: children.value.count, ages: heardAges, askedForAges: false } : null;
  const parsed = parseAnswer(fact, text, ctx.lexicon, known);

  if (parsed.kind === 'invalid') {
    if (parsed.reason === 'needAges') {
      // Not a failure: she gave the count. Keep it as heard, so a reply of just the ages completes it.
      const source = transcript.channel === 'typed' ? 'typed' : 'speech';
      turn.update({ facts: storeHeard(turn.state.facts, { fact: 'children', value: { count: parsed.count, ages: [...parsed.ages] } }, source), awaitingAgesFor: parsed.count });
      return askAges(turn, parsed.count, parsed.ages.length).done();
    }
    const offer = turn.fail('invalid_answer');
    // Say what to fix: a bare "yes", two answers at once, or something not understood.
    const bare = isBareReply(withoutFillers(tokenize(text), ctx.lexicon), ctx.lexicon);
    turn.speak(bare ? 'reask_value' : parsed.reason === 'ambiguous' ? 'reask_one' : parsed.reason === 'notMonthly' ? 'reask_monthly' : 'reask_rephrase');
    if (offer) turn.offerHelpline();
    // While the ages are being collected, ask for the ages again, not the whole children question.
    if (fact === 'children' && awaiting !== null) return askAges(turn, awaiting, heardAges.length).done();
    return turn.ask(fact).done();
  }

  if (parsed.kind === 'skip') {
    const skipped = turn.state.skipped.includes(fact) ? turn.state.skipped : [...turn.state.skipped, fact];
    turn.update({ skipped, awaitingAgesFor: null }).succeed().speak('skip_ack');
    return advance(turn, ctx);
  }

  const entry: FactEntry = parsed;
  const heard = heardEntry(turn.state.heard, fact);
  if (heard !== null && contradicts(heard, entry)) turn.log({ type: 'fact_overridden', fact });
  turn
    .update({ facts: storeConfirmed(turn.state.facts, entry), skipped: turn.state.skipped.filter((f) => f !== fact), awaitingAgesFor: null })
    .log({ type: 'fact_status', fact, status: 'confirmed' })
    .succeed()
    .showFacts();
  return advance(turn, ctx);
}

function smsReply(turn: Turn, ctx: MachineContext, text: string): Transition {
  // A change after the results re-checks every scheme with the new value.
  if (applyRevision(turn, ctx, text)) return evaluate(turn, ctx);
  const tokens = tokenize(text);
  const { groups } = ctx.lexicon;
  if (containsPhrase(tokens, groups.repeat)) {
    if (turn.state.results !== null) speakResults(turn, ctx, turn.state.results);
    return turn.succeed().speak('sms_offer').done();
  }
  const yes = containsPhrase(tokens, [...groups.yes, ...groups.ack]);
  const no = containsPhrase(tokens, groups.no);

  if (yes && !no) {
    const cards = resultCards(turn.state.results ?? [], ctx.schemes, turn.state.facts, turn.state.lang, ctx.phrase);
    const { preview, truncated } = buildSmsPreview(cards, turn.state.lang, ctx.phrase);
    turn.succeed().moveTo('SMS_PREVIEW').emit({ type: 'SHOW_SMS', preview });
    if (truncated) turn.log({ type: 'sms_truncated' });
    return turn.speak('sms_shown').speak('goodbye').moveTo('CLOSED').update({ closedReason: 'finished' }).done();
  }
  if (no && !yes) {
    return turn.succeed().speak('goodbye').moveTo('CLOSED').update({ closedReason: 'finished' }).done();
  }
  const offer = turn.fail('invalid_answer');
  if (offer) turn.offerHelpline();
  return turn.speak('sms_offer').done();
}

function onTranscript(state: SessionState, event: Extract<SessionEvent, { type: 'USER_TRANSCRIPT' }>, ctx: MachineContext): Transition {
  const { transcript } = event;
  const turn = new Turn(state, ctx);
  // Opt-out runs before the confidence check: an unclear "stop" still stops.
  if (isOptOut(transcript.text, ctx.lexicon)) return optOut(turn, transcript.text);
  if (isLowConfidence(transcript)) return lowConfidence(turn);

  const lang = detectLanguage(transcript.text, state.lang);
  if (lang !== state.lang) turn.log({ type: 'language', lang }).update({ lang });

  // A repeat request (in any language) while a question is open says it again; it is not a failed answer.
  if ((state.state === 'DESCRIBE' || state.state === 'CONFIRM_FACT') && isRepeatRequest(transcript.text, ctx.lexicon)) {
    return state.state === 'CONFIRM_FACT' && state.currentFact !== null ? turn.ask(state.currentFact).done() : turn.speak('greeting').done();
  }

  switch (state.state) {
    case 'GREETING':
      return describe(turn.moveTo('DESCRIBE'), ctx, transcript, event);
    case 'DESCRIBE':
      return describe(turn, ctx, transcript, event);
    case 'CONFIRM_FACT':
      return confirm(turn, ctx, transcript);
    case 'RESULTS':
    case 'SMS_OFFER':
      return smsReply(turn, ctx, transcript.text);
    case 'SMS_PREVIEW':
      return turn.speak('goodbye').moveTo('CLOSED').update({ closedReason: 'finished' }).done();
    case 'CLOSED':
      return { state, effects: [] };
  }
}

function onError(state: SessionState, error: SpeechInputError, ctx: MachineContext): Transition {
  const turn = new Turn(state, ctx);
  // A blocked or missing microphone is not the user's failure: point to typing instead.
  if (error.kind === 'not_allowed' || error.kind === 'unsupported') return turn.emit({ type: 'SHOW_INPUT_HELP' }).done();
  return lowConfidence(turn);
}

// The value she gave stays until her new answer replaces it, so results never lose a fact mid-change.
function reopen(state: SessionState, fact: FactKey, ctx: MachineContext): Transition {
  const answering = state.state === 'CONFIRM_FACT' || state.state === 'RESULTS' || state.state === 'SMS_OFFER';
  if (!answering || !requiredFacts(ctx.schemes).includes(fact)) return { state, effects: [] };
  const rest = state.state === 'CONFIRM_FACT' ? state.factQueue.filter((f) => f !== fact) : [];
  return new Turn(state, ctx)
    .update({ factQueue: [fact, ...rest], currentFact: fact, consecutiveFailures: 0, awaitingAgesFor: null })
    .moveTo('CONFIRM_FACT')
    .ask(fact)
    .done();
}

export function reduce(state: SessionState, event: SessionEvent, ctx: MachineContext): Transition {
  if (state.state === 'CLOSED') return { state, effects: [] };
  switch (event.type) {
    case 'SESSION_START':
      if (state.state !== 'GREETING') return { state, effects: [] };
      return new Turn(state, ctx).speak('greeting').moveTo('DESCRIBE').done();
    case 'USER_TRANSCRIPT':
      return onTranscript(state, event, ctx);
    case 'USER_ERROR':
      return onError(state, event.error, ctx);
    case 'REOPEN_FACT':
      return reopen(state, event.fact, ctx);
  }
}
