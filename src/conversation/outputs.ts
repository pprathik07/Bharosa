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

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

/** Spoken summary (conversation-flow.md §7): one headline per scheme, then documents/office once, then the SAMPLE notice. */
export function spokenResults(cards: readonly ResultCard[], lang: Lang, phrase: PhraseFn): SpokenLine[] {
  const lines = cards.map((card) => card.headline);
  const hopeful = cards.filter((card) => card.outcome !== 'DOES_NOT_QUALIFY');
  if (hopeful.length > 0) {
    lines.push(
      phrase('docs_office', lang, {
        documents: unique(hopeful.flatMap((c) => c.documents)).join(', '),
        office: unique(hopeful.map((c) => c.office)).join(', '),
      }),
    );
  }
  if (cards.some((card) => card.dataStatus === 'SAMPLE')) lines.push(phrase('sample_notice', lang));
  return lines;
}

/** The brief's reach measure: a call "found a scheme" when at least one scheme came out Qualifies. */
export function foundAScheme(cards: readonly ResultCard[]): boolean {
  return cards.some((card) => card.outcome === 'QUALIFIES');
}

export function helplineParams(): { helpline: string } {
  return { helpline: HELPLINE_PLACEHOLDER };
}
