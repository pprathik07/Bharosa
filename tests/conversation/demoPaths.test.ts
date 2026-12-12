/**
 * @name demoPaths.test.ts
 * @functionality Every scripted demo caller reaches its promised ending in en and te.
 * @layer tests
 * @see D33
 */
import { describe, expect, it } from 'vitest';
import type { SessionEvent } from '../../src/conversation/events';
import { initialState } from '../../src/conversation/state';
import { DEMO_PATHS, TRY_SAYING } from '../../src/i18n/samples';
import { allEffects, play } from '../../src/testcases/session';
import { RuleBasedExtractor } from '../../src/extraction/ruleBasedExtractor';
import { LEXICON } from '../fixtures/lexicon';

const EXPECTED: Record<string, { widow: string; sms: boolean }> = {
  happy: { widow: 'QUALIFIES', sms: true },
  missing: { widow: 'MAY_QUALIFY', sms: true },
  failed: { widow: 'DOES_NOT_QUALIFY', sms: true },
  correction: { widow: 'QUALIFIES', sms: true },
  selfcorrect: { widow: 'QUALIFIES', sms: true },
  hinglish: { widow: 'QUALIFIES', sms: true },
  lowconf: { widow: 'QUALIFIES', sms: true },
  hindi: { widow: 'QUALIFIES', sms: true },
  offtopic: { widow: 'QUALIFIES', sms: true },
  readback: { widow: 'QUALIFIES', sms: true },
};

describe('demo paths play to their promised ending', () => {
  for (const path of DEMO_PATHS) {
    for (const lang of ['en', 'te'] as const) {
      it(`${path.id} (${lang})`, () => {
        const events: SessionEvent[] = [
          { type: 'SESSION_START' },
          ...path.steps[lang].map(
            (step): SessionEvent => ({
              type: 'USER_TRANSCRIPT',
              transcript: { text: step.text, confidence: step.confidence ?? 0.9, lang, channel: 'speech' },
            }),
          ),
        ];
        const run = play(events, initialState(lang));
        expect(run.state.results?.find((r) => r.schemeId === 'widow_pension')?.outcome).toBe(EXPECTED[path.id]?.widow);
        expect(run.state.state).toBe('CLOSED');
        expect(allEffects(run).some((e) => e.type === 'SHOW_SMS')).toBe(EXPECTED[path.id]?.sms);
      });
    }
  }

  it('the correction path overrides heard children and the low-confidence path offers the helpline', () => {
    const correction = DEMO_PATHS.find((p) => p.id === 'correction');
    const low = DEMO_PATHS.find((p) => p.id === 'lowconf');
    if (correction === undefined || low === undefined) throw new Error('missing path');
    const toEvents = (steps: readonly { text: string; confidence?: number }[]): SessionEvent[] => [
      { type: 'SESSION_START' },
      ...steps.map(
        (s): SessionEvent => ({ type: 'USER_TRANSCRIPT', transcript: { text: s.text, confidence: s.confidence ?? 0.9, lang: 'en', channel: 'speech' } }),
      ),
    ];
    const corrected = allEffects(play(toEvents(correction.steps.en)));
    expect(corrected).toContainEqual({ type: 'LOG', event: { type: 'fact_overridden', fact: 'children' } });
    const unclear = allEffects(play(toEvents(low.steps.en)));
    expect(unclear).toContainEqual({ type: 'LOG', event: { type: 'helpline_offered' } });
  });

  it('every "try saying" sentence is understood as a description', () => {
    const extractor = new RuleBasedExtractor(LEXICON);
    for (const sample of TRY_SAYING) {
      const result = extractor.extract(sample.text, 'en');
      expect(Object.keys(result.facts).length, sample.text).toBeGreaterThan(0);
    }
  });
});

describe('the Stop button word', () => {
  it('is an opt-out in every language', async () => {
    const { isOptOut } = await import('../../src/conversation/optOut');
    const { phrase } = await import('../../src/conversation/phrases');
    for (const lang of ['en', 'te', 'hi'] as const) expect(isOptOut(phrase('ui_stop', lang).text, LEXICON), lang).toBe(true);
  });
});
