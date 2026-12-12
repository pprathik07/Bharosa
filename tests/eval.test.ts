/**
 * @name eval.test.ts
 * @functionality Every eval item passes except the listed known failures, and each known failure still fails (so the list stays honest).
 * @layer tests
 * @see docs/eval-set.md, docs/decisions.md D57
 */
import { describe, expect, it } from 'vitest';
import type { EvalOutcome } from '../src/testcases/eval';
import { runEvalSet } from '../src/testcases/eval';
import { renderEvalReport } from '../src/testcases/evalReport';
import evalSet from './fixtures/eval/eval-set.json';

const { set, outcomes } = runEvalSet(evalSet);
const known = new Set(set.knownFailures.map((k) => k.id));

describe('eval set', () => {
  it('ids are unique and every known failure names a real item', () => {
    const ids = set.items.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of known) expect(ids).toContain(id);
  });

  it('covers te, hi and en, and attacks', () => {
    for (const lang of ['te', 'hi', 'en'] as const) expect(set.items.some((item) => item.lang === lang)).toBe(true);
    expect(set.items.filter((item) => item.category === 'attack').length).toBeGreaterThanOrEqual(8);
  });

  for (const outcome of outcomes) {
    it(`${outcome.id}${known.has(outcome.id) ? ' (known failure)' : ''}`, () => {
      expect({ pass: outcome.pass, actual: outcome.actual }).toEqual({ pass: !known.has(outcome.id), actual: outcome.actual });
    });
  }
});

describe('tags (D65)', () => {
  it('only known tags are accepted, and the text-utterance items are tagged', () => {
    const tagged = set.items.filter((item) => item.tags?.includes('text utterances'));
    expect(tagged.length).toBeGreaterThanOrEqual(15);
    expect(() => runEvalSet({ ...set, items: [{ ...set.items[0], tags: ['made up'] }] })).toThrow();
  });

  it('the report counts each tag on its own', () => {
    const tagged = outcomes.filter((o) => o.tags.includes('text utterances'));
    const report = renderEvalReport(set, outcomes);
    expect(report).toContain('## By tag');
    expect(report).toContain(`| text utterances | ${String(tagged.filter((o) => o.pass).length)} / ${String(tagged.length)} |`);
  });
});

describe('eval report', () => {
  it('lists totals, per-language and per-category tables, and every failure', () => {
    const failing: EvalOutcome = { id: 'x-fail', lang: 'en', category: 'age', tags: [], pass: false, expected: '{"value":1}', actual: '{"value":2}' };
    const report = renderEvalReport(set, [...outcomes, failing]);
    expect(report).toContain(`of ${String(outcomes.length + 1)} passed`);
    expect(report).toContain('## By language');
    expect(report).toContain('## By category');
    expect(report).toContain('| x-fail |');
    expect(report).toContain('new failure');
  });

  it('keeps the run history, first-run failures included, and says it measures text, not speech', () => {
    const report = renderEvalReport(set, outcomes);
    expect(report).toContain('## Run history');
    expect(report).toContain('| 53 / 55 |');
    expect(report).toContain('not speech-recognition accuracy');
  });
});
