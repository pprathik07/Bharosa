/**
 * @name schemes.test.ts
 * @functionality Scheme data validation: SAMPLE/VERIFIED, types, no phone/address/URL.
 * @layer tests
 * @see docs/data-model.md §2
 */
import { describe, expect, it } from 'vitest';
import { DataValidationError, loadSchemes } from '../../src/domain/schemes';
import schemeJson from '../../data/schemes/telangana.json';

type Json = Record<string, unknown>;

const SAMPLE_RULE = { status: 'SAMPLE', sourceUrl: 'SOURCE-URL-PLACEHOLDER', lastVerifiedAt: null };
const VERIFIED_RULE = { status: 'VERIFIED', sourceUrl: 'https://example.gov.in/scheme', lastVerifiedAt: '2026-11-29' };

function withRules(scheme: Json, provenance: Json): Json {
  return { ...scheme, rules: (scheme.rules as Json[]).map((r) => ({ ...r, ...provenance })) };
}

function validScheme(): Json {
  return structuredClone(schemeJson.schemes[0]) as Json;
}

function fileWith(scheme: Json): Json {
  return { state: 'telangana', schemes: [scheme] };
}

function issuesOf(raw: unknown): string {
  try {
    loadSchemes(raw, 'bad.json');
  } catch (error) {
    if (error instanceof DataValidationError) return error.message;
    throw error;
  }
  throw new Error('expected a DataValidationError');
}

describe('data/schemes/telangana.json', () => {
  const file = loadSchemes(schemeJson, 'telangana.json');

  it('is valid and has the five SAMPLE schemes promised in the brief', () => {
    expect(file.schemes.map((s) => s.id)).toEqual(['widow_pension', 'child_scholarship', 'ration_card', 'housing_support', 'skills_training']);
  });

  it('every scheme is SAMPLE with the placeholder source until a human verifies it (D13)', () => {
    for (const scheme of file.schemes) {
      expect(scheme.status).toBe('SAMPLE');
      expect(scheme.sourceUrl).toBe('SOURCE-URL-PLACEHOLDER');
      expect(scheme.lastChecked).toBeNull();
    }
  });
});

describe('loadSchemes rejects bad data, naming file and field', () => {
  it('SAMPLE with a real-looking URL', () => {
    const s = { ...validScheme(), sourceUrl: 'https://example.gov.in' };
    expect(issuesOf(fileWith(s))).toMatch(/^bad\.json: schemes\.0\.sourceUrl: SAMPLE requires/);
  });

  it('VERIFIED without a date or https URL', () => {
    const s = { ...validScheme(), status: 'VERIFIED', sourceUrl: 'SOURCE-URL-PLACEHOLDER' };
    const message = issuesOf(fileWith(s));
    expect(message).toContain('schemes.0.lastChecked: VERIFIED requires a date');
    expect(message).toContain('schemes.0.sourceUrl: VERIFIED requires an https:// URL');
  });

  it('VERIFIED with a non-ISO date', () => {
    const s = { ...validScheme(), status: 'VERIFIED', lastChecked: '29/11/2026', sourceUrl: 'https://example.gov.in' };
    expect(issuesOf(fileWith(s))).toContain('schemes.0.lastChecked: must be an ISO date');
  });

  it('accepts a correctly VERIFIED scheme whose rules are all VERIFIED', () => {
    const s = { ...withRules(validScheme(), VERIFIED_RULE), status: 'VERIFIED', lastChecked: '2026-11-29', sourceUrl: 'https://example.gov.in/scheme' };
    expect(() => loadSchemes(fileWith(s), 'ok.json')).not.toThrow();
  });

  it('rejects a VERIFIED scheme that still has a SAMPLE rule', () => {
    const s = { ...validScheme(), status: 'VERIFIED', lastChecked: '2026-11-29', sourceUrl: 'https://example.gov.in/scheme' };
    expect(issuesOf(fileWith(s))).toContain('schemes.0.rules.0.status: a VERIFIED scheme needs every rule VERIFIED');
  });

  it('allows one VERIFIED rule inside a SAMPLE scheme (verification can go rule by rule)', () => {
    const s = validScheme();
    s.rules = (s.rules as Json[]).map((r, i) => (i === 0 ? { ...r, ...VERIFIED_RULE } : r));
    expect(() => loadSchemes(fileWith(s), 'ok.json')).not.toThrow();
  });

  it("checks each rule's own provenance", () => {
    const fakeSource = withRules(validScheme(), { ...SAMPLE_RULE, sourceUrl: 'https://example.gov.in' });
    expect(issuesOf(fileWith(fakeSource))).toContain("schemes.0.rules.0.sourceUrl: SAMPLE requires 'SOURCE-URL-PLACEHOLDER'");
    const undated = withRules(validScheme(), { ...VERIFIED_RULE, lastVerifiedAt: null });
    expect(issuesOf(fileWith(undated))).toContain('schemes.0.rules.0.lastVerifiedAt: VERIFIED requires a date');
    const missing = withRules(validScheme(), {});
    const bare = { ...missing, rules: (missing.rules as Json[]).map(({ id, description, condition }) => ({ id, description, condition })) };
    expect(issuesOf(fileWith(bare))).toContain('schemes.0.rules.0.status');
  });

  it.each([
    ['age', 'eighteen'],
    ['monthlyIncome', true],
    ['rationCard', 'no'],
    ['maritalStatus', 'divorced'],
    ['hasChildUnder18', 1],
  ])('condition value type must match fact %s', (fact, value) => {
    const s = validScheme();
    s.rules = [{ id: 'R1', description: { en: 'x' }, condition: { fact, op: 'eq', value } , ...SAMPLE_RULE }];
    expect(issuesOf(fileWith(s))).toContain('schemes.0.rules.0.condition');
  });

  it('a numeric op on a boolean fact', () => {
    const s = validScheme();
    s.rules = [{ id: 'R1', description: { en: 'x' }, condition: { fact: 'rationCard', op: 'lt', value: true } , ...SAMPLE_RULE }];
    expect(issuesOf(fileWith(s))).toContain('schemes.0.rules.0.condition.op');
  });

  it('duplicate rule and scheme ids', () => {
    const s = validScheme();
    s.rules = [
      { id: 'R1', description: { en: 'a' }, condition: { fact: 'age', op: 'gte', value: 18 } , ...SAMPLE_RULE },
      { id: 'R1', description: { en: 'b' }, condition: { fact: 'age', op: 'lt', value: 60 } , ...SAMPLE_RULE },
    ];
    expect(issuesOf(fileWith(s))).toContain("schemes.0.rules.1.id: duplicate rule id 'R1'");
    expect(issuesOf({ state: 'telangana', schemes: [validScheme(), validScheme()] })).toContain("schemes.1.id: duplicate scheme id 'widow_pension'");
  });

  it.each([
    ['a phone number', { en: 'Call 040 2345 6789' }, 'phone'],
    ['a street address', { en: 'MRO office, Main Road' }, 'street address'],
    ['a PIN code', { en: 'Office 500001' }, 'street address'],
    ['a URL', { en: 'See www.example.in' }, 'URL'],
  ])('office text with %s', (_, office, word) => {
    const s = { ...validScheme(), office };
    expect(issuesOf(fileWith(s))).toMatch(new RegExp(`schemes\\.0\\.office\\.en: .*${word}`));
  });

  it('documents with a phone number', () => {
    const s = { ...validScheme(), documents: { en: ['Ring +91 98765 43210'] } };
    expect(issuesOf(fileWith(s))).toContain('schemes.0.documents.en.0: must not contain a phone number');
  });

  it('a rule description over 20 words', () => {
    const s = validScheme();
    s.rules = [{ id: 'R1', description: { en: Array.from({ length: 21 }, () => 'word').join(' ') }, condition: { fact: 'age', op: 'gte', value: 18 } }];
    expect(issuesOf(fileWith(s))).toContain('schemes.0.rules.0.description.en: must be at most 20 words');
  });

  it('unknown fields and missing English', () => {
    expect(issuesOf(fileWith({ ...validScheme(), amount: 1000 }))).toContain("Unrecognized key(s) in object: 'amount'");
    expect(issuesOf(fileWith({ ...validScheme(), name: { te: 'x' } }))).toContain('schemes.0.name.en');
  });

  it('not an object at all', () => {
    expect(issuesOf(null)).toMatch(/^bad\.json: \(root\)/);
  });
});
