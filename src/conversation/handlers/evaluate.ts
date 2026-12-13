/**
 * @name evaluate.ts
 * @functionality Runs the rules, logs every decision, shows and speaks the results, then asks one missing fact or offers the SMS.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §6 (Evaluate), §7, docs/decisions.md D18, D43, D56, D123
 */
import type { SpokenLine } from '../../domain/outputs';
import { CONFIRMATION_ORDER, DERIVED_SOURCE } from '../../domain/requiredFacts';
import { evaluateAll } from '../../domain/rules';
import type { FactKey, SchemeResult } from '../../domain/types';
import { FACT_NAME_KEYS } from '../../i18n/keys';
import { callVerdict, resultCards, spokenResults } from '../outputs';
import type { MachineContext, Transition, Turn } from '../turn';

function firstUnaskedMissing(results: readonly SchemeResult[], askedMissing: readonly FactKey[]): { fact: FactKey; schemeId: string } | null {
  for (const fact of CONFIRMATION_ORDER) {
    if (askedMissing.includes(fact)) continue;
    const result = results.find((r) => r.missingFacts.some((derived) => DERIVED_SOURCE[derived] === fact));
    if (result !== undefined) return { fact, schemeId: result.schemeId };
  }
  return null;
}

/**
 * On screen one summary line (D43). On a call the same summary, then a plain verdict, with no rule IDs, only for the
 * schemes she qualifies or may qualify for; the rest stay on screen and "why" still reads them (D61, D123).
 */
export function speakResults(turn: Turn, ctx: MachineContext, results: readonly SchemeResult[]): Turn {
  const cards = resultCards(results, ctx.schemes, turn.state.facts, turn.state.lang, ctx.phrase);
  turn.emit({ type: 'SHOW_RESULTS', cards });
  const lang = turn.state.lang;
  const open = ctx.channel === 'call' ? cards.filter((card) => card.outcome !== 'DOES_NOT_QUALIFY') : [];
  const lines: SpokenLine[] = [...spokenResults(cards, lang, ctx.phrase), ...open.map((card) => callVerdict(card, lang, ctx.phrase))];
  for (const line of lines) turn.emit({ type: 'SPEAK', line });
  return turn;
}

export function evaluate(turn: Turn, ctx: MachineContext): Transition {
  const results = evaluateAll(ctx.schemes, turn.state.facts);
  for (const result of results) {
    const scheme = ctx.schemes.find((s) => s.id === result.schemeId);
    for (const rule of result.ruleResults) turn.log({ type: 'rule_decision', schemeId: result.schemeId, ruleId: rule.ruleId, outcome: rule.outcome });
    turn.log({ type: 'scheme_result', schemeId: result.schemeId, outcome: result.outcome });
    if (scheme !== undefined) turn.log({ type: 'data_status', schemeId: scheme.id, status: scheme.status });
  }
  // Once results exist the read-back is over for this call (D45).
  turn.update({ results, factQueue: [], currentFact: null, readbackDone: true });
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
