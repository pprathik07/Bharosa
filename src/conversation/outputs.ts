/**
 * @name outputs.ts
 * @functionality Builds the facts table rows, result cards (with rule trace) and spoken result lines.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §7
 */
import type { FactsTableRow, PhraseFn, ResultCard, RuleLine, SpokenLine } from '../domain/outputs';
import { DERIVED_SOURCE } from '../domain/requiredFacts';
import type { ExtractedFacts, FactKey, Facts, Lang, Localized, LocalizedList, RuleOutcome, Scheme, SchemeResult } from '../domain/types';
import { HELPLINE_PLACEHOLDER } from '../domain/types';
import { FACT_NAME_KEYS } from '../i18n/keys';
import { confirmedEntry, contradicts, displayValue, heardEntry } from './factValues';

export function localize(text: Localized, lang: Lang): string {
  return text[lang] ?? text.en;
}

export function localizeList(list: LocalizedList, lang: Lang): string[] {
  return list[lang] ?? list.en;
}

export function factsTableRows(facts: Facts, heard: ExtractedFacts, shown: readonly FactKey[], lang: Lang, phrase: PhraseFn): FactsTableRow[] {
  return shown.map((fact) => {
    const heardValue = heardEntry(heard, fact);
    const confirmedValue = confirmedEntry(facts, fact);
    return {
      fact,
      status: facts[fact].status,
      heard: heardValue === null ? null : displayValue(heardValue, lang, phrase),
      confirmed: confirmedValue === null ? null : displayValue(confirmedValue, lang, phrase),
      overridden: heardValue !== null && confirmedValue !== null && contradicts(heardValue, confirmedValue),
    };
  });
}

function schemeById(schemes: readonly Scheme[], id: string): Scheme {
  const scheme = schemes.find((s) => s.id === id);
  if (scheme === undefined) throw new Error(`Result for unknown scheme '${id}'`);
  return scheme;
}

function ruleLines(scheme: Scheme, result: SchemeResult, outcome: RuleOutcome, facts: Facts, lang: Lang, phrase: PhraseFn): RuleLine[] {
  return scheme.rules
    .filter((_, i) => result.ruleResults[i]?.outcome === outcome)
    .map((rule) => {
      const fact = DERIVED_SOURCE[rule.condition.fact];
      const entry = confirmedEntry(facts, fact);
      return { id: rule.id, description: localize(rule.description, lang), fact, value: entry === null ? null : displayValue(entry, lang, phrase) };
    });
}

function headline(scheme: Scheme, result: SchemeResult, lang: Lang, phrase: PhraseFn): SpokenLine {
  const schemeName = localize(scheme.name, lang);
  if (result.outcome === 'QUALIFIES') {
    return phrase('result_qualifies', lang, { schemeName, ruleIds: scheme.rules.map((r) => r.id).join(', ') });
  }
  if (result.outcome === 'DOES_NOT_QUALIFY') {
    const failed = scheme.rules.find((r) => r.id === result.failedRuleIds[0]);
    if (failed === undefined) throw new Error(`Scheme '${scheme.id}' failed without a failed rule`);
    return phrase('result_not', lang, { schemeName, ruleId: failed.id, ruleDescription: localize(failed.description, lang) });
  }
  const firstMissing = result.missingFacts[0];
  const unknownRule = scheme.rules.find((r, i) => result.ruleResults[i]?.outcome === 'unknown' && r.condition.fact === firstMissing);
  if (firstMissing === undefined || unknownRule === undefined) throw new Error(`Scheme '${scheme.id}' may qualify without a missing fact`);
  const factName = phrase(FACT_NAME_KEYS[DERIVED_SOURCE[firstMissing]], lang).text;
  return phrase('result_may', lang, { schemeName, factName, ruleId: unknownRule.id });
}

export function resultCards(results: readonly SchemeResult[], schemes: readonly Scheme[], facts: Facts, lang: Lang, phrase: PhraseFn): ResultCard[] {
  return results.map((result) => {
    const scheme = schemeById(schemes, result.schemeId);
    return {
      schemeId: scheme.id,
      schemeName: localize(scheme.name, lang),
      outcome: result.outcome,
      headline: headline(scheme, result, lang, phrase),
      matchedRules: ruleLines(scheme, result, 'pass', facts, lang, phrase),
      failedRules: ruleLines(scheme, result, 'fail', facts, lang, phrase),
      unknownRules: ruleLines(scheme, result, 'unknown', facts, lang, phrase),
      missingFacts: result.missingFacts,
      documents: localizeList(scheme.documents, lang),
      office: localize(scheme.office, lang),
      sourceUrl: scheme.sourceUrl,
      dataStatus: scheme.status,
      lastChecked: scheme.lastChecked,
    };
  });
}

/**
 * On a call (no screen) one verdict per scheme in plain words with her stated value, never a rule ID:
 * the IDs stay on screen and in the SMS (D61).
 */
export function callVerdict(card: ResultCard, lang: Lang, phrase: PhraseFn): SpokenLine {
  const reason = (rule: RuleLine): string => phrase('call_reason', lang, { rule: rule.description, value: rule.value ?? '' }).text;
  if (card.outcome === 'QUALIFIES') {
    return phrase('call_result_qualifies', lang, { schemeName: card.schemeName, reasons: card.matchedRules.map(reason).join('; ') });
  }
  const failed = card.failedRules[0];
  if (card.outcome === 'DOES_NOT_QUALIFY' && failed !== undefined) {
    return phrase('call_result_not', lang, { schemeName: card.schemeName, reason: reason(failed) });
  }
  const missing = card.unknownRules[0];
  if (missing === undefined) throw new Error(`Scheme '${card.schemeId}' has no rule to explain its verdict`);
  return phrase('call_result_may', lang, { schemeName: card.schemeName, factName: phrase(FACT_NAME_KEYS[missing.fact], lang).text });
}

/** Spoken at the end: one short line. Every verdict, rule and document is already on screen (D43). */
export function spokenResults(cards: readonly ResultCard[], lang: Lang, phrase: PhraseFn): SpokenLine[] {
  const qualifies = cards.filter((card) => card.outcome === 'QUALIFIES').length;
  return [phrase('results_summary', lang, { qualifies: String(qualifies), total: String(cards.length) })];
}

/** The brief's reach measure: a call "found a scheme" when at least one scheme came out Qualifies. */
export function foundAScheme(cards: readonly ResultCard[]): boolean {
  return cards.some((card) => card.outcome === 'QUALIFIES');
}

export function helplineParams(): { helpline: string } {
  return { helpline: HELPLINE_PLACEHOLDER };
}
