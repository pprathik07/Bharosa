/**
 * @name declutter.test.ts
 * @functionality The decluttered UI's pure parts: fact chip states (text, not colour), the first-answer helper line, the two try-saying cards, and the ?demo=1 switch.
 * @layer tests
 * @see docs/decisions.md D66
 */
import { describe, expect, it } from 'vitest';
import { chipFor, factsStarted } from '../../src/app/components/factChips';
import { trySayingCards } from '../../src/app/components/trySaying';
import { demoRequested } from '../../src/app/config';
import type { FactsTableRow } from '../../src/domain/outputs';
import { TRY_SAYING } from '../../src/i18n/samples';

const row = (over: Partial<FactsTableRow>): FactsTableRow => ({ fact: 'age', status: 'missing', heard: null, confirmed: null, overridden: false, ...over });
const view = { stateName: 'CONFIRM_FACT' as const, currentFact: 'age' as const, skipped: [] };

describe('fact chips (D66 (5))', () => {
  it('each state is named by a phrase key, never by colour alone', () => {
    expect(chipFor('maritalStatus', undefined, view)).toEqual({ state: 'empty', value: null, statusKey: 'ui_chip_missing', canChange: false });
    expect(chipFor('age', undefined, view).statusKey).toBe('ui_chip_asking');
    expect(chipFor('age', row({ status: 'confirmed', confirmed: '35' }), view)).toEqual({ state: 'confirmed', value: '35', statusKey: 'ui_chip_confirmed', canChange: true });
    expect(chipFor('maritalStatus', row({ fact: 'maritalStatus', status: 'heard', heard: 'widowed' }), view).statusKey).toBe('ui_chip_heard');
    expect(chipFor('landAcres', undefined, { ...view, skipped: ['landAcres'] }).statusKey).toBe('ui_status_skipped');
  });

  it('a heard value is hidden while its own question is open, so a yes cannot confirm it (D6)', () => {
    expect(chipFor('age', row({ status: 'heard', heard: '35' }), view)).toMatchObject({ state: 'asking', value: null });
  });

  it('a confirmed chip cannot be reopened once the call is closed', () => {
    expect(chipFor('age', row({ status: 'confirmed', confirmed: '35' }), { ...view, stateName: 'CLOSED' }).canChange).toBe(false);
  });

  it('the helper line shows only until any chip has something to say', () => {
    const idle = { stateName: 'DESCRIBE' as const, currentFact: null, skipped: [] };
    expect(factsStarted(['age', 'landAcres'], [], idle)).toBe(false);
    expect(factsStarted(['age', 'landAcres'], [], view)).toBe(true);
    expect(factsStarted(['age'], [row({ status: 'heard', heard: '35' })], idle)).toBe(true);
  });
});

describe('try saying (D66 (7))', () => {
  it('shows two cards, her language first then the mixed one, and keeps the rest for More examples', () => {
    for (const lang of ['te', 'hi', 'en'] as const) {
      const { first, more } = trySayingCards(lang);
      expect(first.map((s) => s.tag)).toEqual([lang, 'mixed']);
      expect([...first, ...more]).toHaveLength(TRY_SAYING.length);
      expect(new Set([...first, ...more].map((s) => s.text)).size).toBe(TRY_SAYING.length);
    }
  });
});

describe('demo scenarios (D66 (3))', () => {
  it('open on load only with ?demo=1', () => {
    expect(demoRequested('?demo=1')).toBe(true);
    expect(demoRequested('?demo=0')).toBe(false);
    expect(demoRequested('')).toBe(false);
  });
});
