/**
 * @name mergeExtraction.ts
 * @functionality Combines the rule-based extraction with an optional model extraction (model wins on overlap).
 * @layer extraction (pure)
 * @see docs/system-design.md §11, D2
 */
import type { ExtractionResult } from './extractor';

/**
 * The model only ever fills `heard` facts, and every deciding fact is re-asked, so letting it win on
 * overlap cannot change an eligibility result; it can only make the next question better informed.
 */
export function mergeExtraction(rules: ExtractionResult, model: ExtractionResult | null): ExtractionResult {
  if (model === null) return rules;
  return {
    facts: { ...rules.facts, ...model.facts },
    schemeKeywordFound: rules.schemeKeywordFound || model.schemeKeywordFound,
    lang: rules.lang,
  };
}
