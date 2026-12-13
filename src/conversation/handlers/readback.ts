/**
 * @name readback.ts
 * @functionality The READBACK stage: reads back every confirmed value and takes corrections by value; "yes" or silence confirms nothing new.
 * @layer conversation (pure)
 * @see docs/readback-spec.md, docs/decisions.md D45
 */
import { requiredFacts } from '../../domain/requiredFacts';
import { coveredBy, contentTokens, findPhrases, tokenize, withoutFillers } from '../../extraction/lexicon';
import type { Lexicon, Token } from '../../extraction/lexicon';
import { matchMaritalStatus } from '../../extraction/ruleBasedExtractor';
import { FACT_NAME_KEYS } from '../../i18n/keys';
import type { ParseResult } from '../confirmAnswer';
import { isBareReply } from '../confirmAnswer';
import type { FactEntry } from '../factValues';
import { confirmedEntry, contradicts, displayValue, storeConfirmed, storeHeard } from '../factValues';
import type { NamedAnswer } from '../revision';
import { namedAnswer } from '../revision';
import type { MachineContext, Transition, Turn } from '../turn';
import { evaluate } from './evaluate';
import { askAges, reaskKey } from './reply';

export const MAX_READBACK_CORRECTIONS = 3;

export function enterReadback(turn: Turn, ctx: MachineContext): Transition {
  const lang = turn.state.lang;
  turn.update({ factQueue: [], currentFact: null }).moveTo('READBACK').speak('readback_intro');
  for (const fact of requiredFacts(ctx.schemes)) {
    const entry = confirmedEntry(turn.state.facts, fact);
    const value = entry === null ? ctx.phrase('value_not_given', lang).text : displayValue(entry, lang, ctx.phrase);
    turn.speak('readback_line', { factName: ctx.phrase(FACT_NAME_KEYS[fact], lang).text, value });
  }
  return turn.speak('readback_prompt').done();
}

/** Marital words are unique to their fact, so "separated" alone is a correction without naming it. */
function implicitAnswer(tokens: readonly Token[], ctx: MachineContext): NamedAnswer | null {
  const statuses = matchMaritalStatus(tokens, ctx.lexicon);
  const [status] = statuses;
  if (statuses.length !== 1 || status === undefined || isBareReply(tokens, ctx.lexicon)) return null;
  return { fact: 'maritalStatus', result: { kind: 'value', fact: 'maritalStatus', value: status } };
}

/**
 * An owner-supplied go-ahead phrase anywhere in her reply ("nothing wrong, all is right. what next?", D97).
 * It does not count when a "no" word follows it or a negation word comes just before it ("not next").
 * A "no" word before it is fine: "nothing [is wrong]" says the read-back was right.
 */
function goAheadInside(tokens: readonly Token[], lexicon: Lexicon): boolean {
  const { readbackGoAhead, no, negation } = lexicon.groups;
  return findPhrases(tokens, readbackGoAhead).some((span) => {
    const negatedAfter = findPhrases(tokens.slice(span.end), no)[0]?.start === 0;
    const negatedBefore = findPhrases(tokens.slice(0, span.start), negation).at(-1)?.end === span.start;
    return !negatedAfter && !negatedBefore;
  });
}

function correct(turn: Turn, ctx: MachineContext, entry: FactEntry): Transition {
  const before = confirmedEntry(turn.state.facts, entry.fact);
  if (before !== null && contradicts(before, entry)) turn.log({ type: 'fact_overridden', fact: entry.fact });
  const corrections = turn.state.readbackCorrections + 1;
  turn
    .update({ facts: storeConfirmed(turn.state.facts, entry), skipped: turn.state.skipped.filter((f) => f !== entry.fact), readbackCorrections: corrections })
    .log({ type: 'fact_status', fact: entry.fact, status: 'confirmed' })
    .succeed()
    .showFacts()
    .speak('revised_ack', { factName: ctx.phrase(FACT_NAME_KEYS[entry.fact], turn.state.lang).text, value: displayValue(entry, turn.state.lang, ctx.phrase) });
  if (corrections >= MAX_READBACK_CORRECTIONS) return evaluate(turn.speak('readback_limit'), ctx);
  return turn.speak('readback_prompt').done();
}

function unclear(turn: Turn, result: ParseResult | null, bare: boolean): Transition {
  const offer = turn.fail('invalid_answer');
  turn.speak(result !== null && result.kind === 'invalid' ? reaskKey(result, bare) : 'reask_rephrase');
  if (offer) turn.offerHelpline();
  // After an unclear reply the short retry, not the whole prompt again (D98).
  return turn.speak('readback_retry').done();
}

function onNamed(turn: Turn, ctx: MachineContext, named: NamedAnswer, transcriptSource: 'speech' | 'typed'): Transition {
  const { result } = named;
  if (result.kind === 'value') return correct(turn, ctx, result);
  if (result.kind === 'invalid' && result.reason === 'needAges') {
    // "children 3": collect the ages with the usual question, then read back again (readbackDone is still false).
    const facts = storeHeard(turn.state.facts, { fact: 'children', value: { count: result.count, ages: [...result.ages] } }, transcriptSource);
    turn.update({ facts, awaitingAgesFor: result.count, factQueue: ['children'], currentFact: 'children' }).moveTo('CONFIRM_FACT');
    return askAges(turn, result.count, result.ages.length).done();
  }
  return unclear(turn, result, false);
}

export function readbackReply(turn: Turn, ctx: MachineContext, text: string, source: 'speech' | 'typed'): Transition {
  const { lexicon } = ctx;
  const tokens = withoutFillers(tokenize(text), lexicon);
  if (coveredBy(tokens, lexicon.groups.repeat)) return enterReadback(turn.succeed(), ctx);

  const named = namedAnswer(tokens, null, requiredFacts(ctx.schemes), lexicon) ?? implicitAnswer(tokens, ctx);
  if (named !== null) return onNamed(turn, ctx, named, source);

  // Moving on confirms nothing: every fact was already confirmed by the value she said (D45, N2).
  if (coveredBy(tokens, [...lexicon.groups.yes, ...lexicon.groups.ack, ...lexicon.groups.proceed]) || goAheadInside(tokens, lexicon)) {
    return evaluate(turn.succeed(), ctx);
  }

  const content = contentTokens(tokens);
  const onlyNumbers = content.length > 0 && content.every((t) => t.kind === 'number' || lexicon.numbers.units.has(t.kind === 'word' ? t.text : ''));
  if (onlyNumbers || coveredBy(tokens, [...lexicon.groups.no, ...lexicon.groups.revise])) return turn.succeed().speak('readback_which').done();
  return unclear(turn, null, isBareReply(tokens, lexicon));
}

/** Silence at the read-back means "nothing to correct". */
export function readbackSilence(turn: Turn, ctx: MachineContext): Transition {
  return evaluate(turn, ctx);
}
