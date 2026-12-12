/**
 * @name confirm.ts
 * @functionality DESCRIBE and CONFIRM_FACT: free speech becomes heard facts, then each deciding fact is confirmed by her stated value.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §6, docs/decisions.md D17, D33, D34, D37, D42, D45
 */
import { requiredFacts } from '../../domain/requiredFacts';
import { FACT_KEYS } from '../../domain/types';
import { tokenize, withoutFillers } from '../../extraction/lexicon';
import { FACT_NAME_KEYS } from '../../i18n/keys';
import type { Transcript } from '../../ports/speechInput';
import { isBareReply, parseAnswer } from '../confirmAnswer';
import type { SessionEvent } from '../events';
import type { FactEntry } from '../factValues';
import { contradicts, displayValue, heardEntry, storeConfirmed, storeHeard } from '../factValues';
import { detectRevision } from '../revision';
import type { MachineContext, Transition, Turn } from '../turn';
import { evaluate } from './evaluate';
import { enterReadback } from './readback';
import { askAges, reaskKey } from './reply';

/** Next question; when none is left, the read-back on the first pass (D45), otherwise the results. */
export function advance(turn: Turn, ctx: MachineContext): Transition {
  const queue = turn.state.factQueue.slice(1);
  const next = queue[0];
  if (next !== undefined) return turn.update({ factQueue: queue, currentFact: next }).ask(next).done();
  turn.update({ factQueue: [], currentFact: null });
  return turn.state.readbackDone ? evaluate(turn, ctx) : enterReadback(turn, ctx);
}

export function describe(turn: Turn, ctx: MachineContext, transcript: Transcript, event: Extract<SessionEvent, { type: 'USER_TRANSCRIPT' }>): Transition {
  const extraction = event.extraction ?? ctx.extractor.extract(transcript.text, turn.state.lang);
  if (Object.keys(extraction.facts).length === 0 && !extraction.schemeKeywordFound) {
    const offer = turn.fail('out_of_scope');
    turn.outOfScope();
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
export function applyRevision(turn: Turn, ctx: MachineContext, text: string): boolean {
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

export function confirm(turn: Turn, ctx: MachineContext, transcript: Transcript): Transition {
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
    turn.speak(reaskKey(parsed, isBareReply(withoutFillers(tokenize(text), ctx.lexicon), ctx.lexicon)));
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
