/**
 * @name sms.test.ts
 * @functionality SMS encoding, segment counts, truncation order, determinism.
 * @layer tests
 * @see docs/data-model.md §4
 */
import { describe, expect, it } from 'vitest';
import { resultCards } from '../../src/conversation/outputs';
import { phrase } from '../../src/conversation/phrases';
import { buildSmsPreview, smsEncoding, smsSegments } from '../../src/conversation/sms';
import { evaluateAll } from '../../src/domain/rules';
import type { ResultCard } from '../../src/domain/outputs';
import { caseContext } from '../../src/testcases/context';
import { factsA } from '../fixtures/facts';

function cards(lang: 'en' | 'te'): ResultCard[] {
  const { schemes } = caseContext();
  return resultCards(evaluateAll(schemes, factsA()), schemes, factsA(), lang, phrase);
}

describe('SMS encoding and segments', () => {
  it('plain English is GSM-7; Telugu is UNICODE', () => {
    expect(smsEncoding('Widow pension: Qualifies (R1, R2)\nHelp: X')).toBe('GSM-7');
    expect(smsEncoding('వితంతు పింఛను')).toBe('UNICODE');
  });

  it('counts 160/153 for GSM-7 and 70/67 for UNICODE', () => {
    expect(smsSegments('a'.repeat(160))).toBe(1);
    expect(smsSegments('a'.repeat(161))).toBe(2);
    expect(smsSegments('a'.repeat(306))).toBe(2);
    expect(smsSegments('a'.repeat(307))).toBe(3);
    expect(smsSegments('{'.repeat(80))).toBe(1);
    expect(smsSegments('{'.repeat(81))).toBe(2);
    expect(smsSegments('అ'.repeat(70))).toBe(1);
    expect(smsSegments('అ'.repeat(71))).toBe(2);
  });
});

describe('buildSmsPreview', () => {
  it('lists every scheme with its outcome and rule IDs, the placeholders and the SAMPLE line; never sends', () => {
    const { preview, truncated } = buildSmsPreview(cards('en'), 'en', phrase);
    expect(preview.text.split('\n')).toEqual([
      'Bharosa summary:',
      'Widow pension: Qualifies (R1, R2, R3)',
      'Child scholarship: Qualifies (R1, R2)',
      'Ration card: Does not qualify (R1)',
      'Housing support: May qualify (R2)',
      'Skills training: Qualifies (R1, R2)',
      'Documents: SAMPLE document 1, SAMPLE document 2',
      'Office: OFFICE-PLACEHOLDER',
      'Source: SOURCE-URL-PLACEHOLDER',
      'Help: HELPLINE-PLACEHOLDER',
      'Sample data, not official rules.',
    ]);
    expect(preview).toMatchObject({ lang: 'en', encoding: 'GSM-7', sent: false });
    expect(preview.segments).toBeLessThanOrEqual(3);
    expect(truncated).toBe(false);
  });

  it('is deterministic', () => {
    expect(buildSmsPreview(cards('en'), 'en', phrase)).toEqual(buildSmsPreview(cards('en'), 'en', phrase));
  });

  it('drops documents first, then rule IDs, when a message is too long', () => {
    const long = cards('en').map((c) => ({ ...c, documents: ['x'.repeat(400)] }));
    const { preview, truncated } = buildSmsPreview(long, 'en', phrase);
    expect(truncated).toBe(true);
    expect(preview.text).not.toContain('Documents:');
    expect(preview.text).toContain('(R1, R2, R3)');
  });

  it('Telugu summaries are UNICODE', () => {
    expect(buildSmsPreview(cards('te'), 'te', phrase).preview.encoding).toBe('UNICODE');
  });
});
