/**
 * @name extractor.test.ts
 * @functionality Rule-based extractor against the fixture; strict extraction schema.
 * @layer tests
 * @see docs/testing.md §3 case 10
 */
import { describe, expect, it } from 'vitest';
import { ExtractionResultSchema } from '../../src/extraction/extractor';
import { RuleBasedExtractor } from '../../src/extraction/ruleBasedExtractor';
import fixture from '../fixtures/model-output.json';
import { LEXICON } from '../fixtures/lexicon';

const extractor = new RuleBasedExtractor(LEXICON);

describe('RuleBasedExtractor', () => {
  it.each(fixture.map((entry) => [entry.text, entry] as const))('%s', (_, entry) => {
    const result = extractor.extract(entry.text, entry.lang as 'te' | 'en' | 'hi');
    expect(result.facts).toEqual(entry.expectedFacts);
    expect(result.schemeKeywordFound).toBe(entry.schemeKeywordFound);
  });

  it('every output passes the strict schema a model would also have to meet', () => {
    for (const entry of fixture) {
      expect(ExtractionResultSchema.safeParse(extractor.extract(entry.text, 'en')).success).toBe(true);
    }
  });

  it('is deterministic', () => {
    const text = fixture[0]?.text ?? '';
    expect(extractor.extract(text, 'te')).toEqual(extractor.extract(text, 'te'));
  });

  it('does not count "not married" as married', () => {
    expect(extractor.extract('I am not married', 'en').facts).toEqual({ maritalStatus: 'single' });
  });
});

describe('ExtractionResultSchema', () => {
  const valid = { facts: { age: 35 }, schemeKeywordFound: false, lang: 'en' };

  it('accepts a valid result', () => {
    expect(ExtractionResultSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ['an unknown fact', { ...valid, facts: { caste: 'x' } }],
    ['an extra top-level field', { ...valid, note: 'free text' }],
    ['free-text occupation', { ...valid, facts: { occupation: 'She cleans houses near the temple' } }],
    ['age out of range', { ...valid, facts: { age: 300 } }],
    ['age 0 (D69)', { ...valid, facts: { age: 0 } }],
    ['a fractional income', { ...valid, facts: { monthlyIncome: 10.5 } }],
    ['more ages than children', { ...valid, facts: { children: { count: 1, ages: [3, 4] } } }],
    ['an unknown language', { ...valid, lang: 'ta' }],
  ])('rejects %s', (_, value) => {
    expect(ExtractionResultSchema.safeParse(value).success).toBe(false);
  });
});
