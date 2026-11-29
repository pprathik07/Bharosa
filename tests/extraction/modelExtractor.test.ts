/**
 * @name modelExtractor.test.ts
 * @functionality The optional model extractor: provider choice by key, strict validation, merge, and fallback to rules on any failure.
 * @layer tests
 * @see docs/system-design.md §11, docs/decisions.md D2, D36
 */
import { describe, expect, it } from 'vitest';
import { chooseProvider } from '../../server/apiPlugin';
import { toExtraction } from '../../server/extractSchema';
import { extractWithGemini, GEMINI_DEFAULT_MODEL } from '../../server/geminiExtract';
import { extractWithModel, serverFeatures } from '../../src/app/aiExtraction';
import type { ExtractionResult } from '../../src/extraction/extractor';
import { mergeExtraction } from '../../src/extraction/mergeExtraction';
import { RuleBasedExtractor } from '../../src/extraction/ruleBasedExtractor';
import { LEXICON } from '../fixtures/lexicon';

const rules = new RuleBasedExtractor(LEXICON);
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status });
const NULL_FACTS = { age: null, maritalStatus: null, childrenCount: null, childAges: [], landAcres: null, monthlyIncome: null, rationCard: null, occupation: null };
const signal = (): AbortSignal => AbortSignal.timeout(1000);

describe('provider choice', () => {
  it('no key means basic mode; Gemini wins over Claude; MODEL_NAME overrides', () => {
    expect(chooseProvider({})).toBeNull();
    expect(chooseProvider({ GEMINI_API_KEY: '  ' })).toBeNull();
    expect(chooseProvider({ GEMINI_API_KEY: 'g', ANTHROPIC_API_KEY: 'a' })?.name).toBe('gemini');
    expect(chooseProvider({ GEMINI_API_KEY: 'g' })?.config.model).toBe(GEMINI_DEFAULT_MODEL);
    expect(chooseProvider({ ANTHROPIC_API_KEY: 'a', MODEL_NAME: 'm' })).toMatchObject({ name: 'claude', config: { model: 'm' } });
  });
});

describe('strict validation of model output', () => {
  it('drops nulls and maps children', () => {
    const raw = { schemeKeywordFound: true, facts: { ...NULL_FACTS, age: 42, maritalStatus: 'widowed', childrenCount: 2, childAges: [9] } };
    expect(toExtraction(raw, 'te')).toEqual({ facts: { age: 42, maritalStatus: 'widowed', children: { count: 2, ages: [9] } }, schemeKeywordFound: true, lang: 'te' });
  });

  it('rejects out-of-range, unknown labels and extra keys', () => {
    expect(toExtraction({ schemeKeywordFound: false, facts: { ...NULL_FACTS, age: 300 } }, 'en')).toBeNull();
    expect(toExtraction({ schemeKeywordFound: false, facts: { ...NULL_FACTS, maritalStatus: 'divorced' } }, 'en')).toBeNull();
    expect(toExtraction({ schemeKeywordFound: false, facts: { ...NULL_FACTS, occupation: 'Rich Person!' } }, 'en')).toBeNull();
    expect(toExtraction({ facts: {} }, 'en')).toBeNull();
    expect(toExtraction('nope', 'en')).toBeNull();
  });
});

describe('Gemini call (mocked, offline)', () => {
  const reply = (text: string): Response => json({ candidates: [{ content: { parts: [{ text }] } }] });

  it('sends the key in a header, not the URL, and parses the JSON reply', async () => {
    let seen: { url: string; init: RequestInit } | null = null;
    const result = await extractWithGemini('x', 'en', { apiKey: 'secret', model: 'm' }, signal(), (url, init) => {
      seen = { url, init };
      return Promise.resolve(reply(JSON.stringify({ schemeKeywordFound: true, facts: { ...NULL_FACTS, monthlyIncome: 6000 } })));
    });
    expect(result?.facts).toEqual({ monthlyIncome: 6000 });
    expect(seen).not.toBeNull();
    const call = seen as unknown as { url: string; init: RequestInit };
    expect(call.url).not.toContain('secret');
    expect(call.init.headers).toMatchObject({ 'x-goog-api-key': 'secret' });
  });

  it('returns null on an HTTP error or a non-JSON reply', async () => {
    expect(await extractWithGemini('x', 'en', { apiKey: 'k', model: 'm' }, signal(), () => Promise.resolve(json({}, 429)))).toBeNull();
    expect(await extractWithGemini('x', 'en', { apiKey: 'k', model: 'm' }, signal(), () => Promise.resolve(reply('not json')))).toBeNull();
  });
});

describe('browser side: merge and fallback', () => {
  const model: ExtractionResult = { facts: { age: 40, landAcres: 0 }, schemeKeywordFound: false, lang: 'en' };

  it('model wins on overlap, keyword is an OR, language stays the rules one', () => {
    const base: ExtractionResult = { facts: { age: 30, rationCard: true }, schemeKeywordFound: true, lang: 'te' };
    expect(mergeExtraction(base, model)).toEqual({ facts: { age: 40, rationCard: true, landAcres: 0 }, schemeKeywordFound: true, lang: 'te' });
    expect(mergeExtraction(base, null)).toBe(base);
  });

  it('uses the model when it answers, and the rules alone when it fails, times out or is off-shape', async () => {
    const text = 'I am 30 and a widow';
    const ok = await extractWithModel(text, 'en', rules, () => Promise.resolve(json(model)));
    expect(ok).toMatchObject({ usedModel: true, extraction: { facts: { age: 40, maritalStatus: 'widowed', landAcres: 0 } } });

    const alone = rules.extract(text, 'en');
    for (const fetchFn of [() => Promise.reject(new Error('down')), () => Promise.resolve(json({ error: 'no_key' }, 503)), () => Promise.resolve(json({ facts: { age: -1 } }))]) {
      expect(await extractWithModel(text, 'en', rules, fetchFn)).toEqual({ usedModel: false, extraction: alone });
    }
    const hang = (_url: string, init?: RequestInit): Promise<Response> =>
      new Promise((_, reject) => init?.signal?.addEventListener('abort', () => { reject(new Error('aborted')); }));
    expect(await extractWithModel(text, 'en', rules, hang, 20)).toEqual({ usedModel: false, extraction: alone });
  });

  it('the AI badge and server voice switch on only when the server reports them', async () => {
    expect(await serverFeatures(() => Promise.resolve(json({ model: true, speech: true })))).toEqual({ model: true, speech: true });
    expect(await serverFeatures(() => Promise.resolve(json({ model: true })))).toEqual({ model: true, speech: false });
    expect(await serverFeatures(() => Promise.resolve(new Response('<html>', { status: 200 })))).toEqual({ model: false, speech: false });
    expect(await serverFeatures(() => Promise.reject(new Error('offline')))).toEqual({ model: false, speech: false });
  });
});
