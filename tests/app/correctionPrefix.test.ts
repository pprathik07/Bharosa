/**
 * @name correctionPrefix.test.ts
 * @functionality The read-back "Change" prefill is always a fact name the read-back parser knows, in every language, and never carries a value.
 * @layer test
 * @see src/app/components/correctionPrefix.ts
 */
import { describe, expect, it } from 'vitest';
import { correctionPrefix } from '../../src/app/components/correctionPrefix';
import { loadAppData } from '../../src/app/data';
import type { RevisableFact } from '../../src/extraction/lexicon';

const data = loadAppData();
if (!data.ok) throw new Error(data.problems.join('\n'));
const lexicon = data.lexicon;
const FACTS: readonly RevisableFact[] = ['age', 'maritalStatus', 'children', 'landAcres', 'monthlyIncome', 'rationCard'];

describe('correctionPrefix', () => {
  for (const lang of ['en', 'te', 'hi'] as const) {
    for (const fact of FACTS) {
      it(`${lang} ${fact}: a known fact name followed by a space, no digits`, () => {
        const prefix = correctionPrefix(fact, lang, lexicon);
        const known = lexicon.factNames[fact].map((phrase) => phrase.join(' '));
        expect(prefix.endsWith(' ')).toBe(true);
        expect(known).toContain(prefix.trimEnd());
        expect(prefix).not.toMatch(/\d/);
      });
    }
  }

  it('uses the plain "age " the read-back line itself suggests', () => {
    expect(correctionPrefix('age', 'en', lexicon)).toBe('age ');
  });
});
