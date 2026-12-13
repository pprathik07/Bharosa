/**
 * @name magnitudeWords.test.ts
 * @functionality Thousand, lakh and crore words are answers only to the income question; at age, land and children they are asked again (D82).
 * @layer test
 * @see src/conversation/confirmAnswer.ts, docs/decisions.md D82
 */
import { describe, expect, it } from 'vitest';
import { parseAnswer } from '../../src/conversation/confirmAnswer';
import { caseContext } from '../../src/testcases/context';

const { lexicon } = caseContext();
const MAGNITUDE_ANSWERS = {
  en: ['2 thousand', 'one lakh', 'one crore', '5k'],
  hi: ['दो हज़ार', 'एक लाख', 'do hajar', 'एक करोड़'],
  te: ['రెండు వేలు', 'ఒక లక్ష', 'ఒక కోటి', 'rendu velu'],
} as const;

describe('magnitude words (D82)', () => {
  for (const [lang, answers] of Object.entries(MAGNITUDE_ANSWERS)) {
    it.each(answers)(`${lang}: "%s" is refused for age, land and children`, (text) => {
      for (const fact of ['age', 'landAcres', 'children'] as const) expect(parseAnswer(fact, text, lexicon), `${fact} ${text}`).toEqual({ kind: 'invalid' });
    });

    it.each(answers)(`${lang}: "%s" is still an income`, (text) => {
      expect(parseAnswer('monthlyIncome', text, lexicon)).toMatchObject({ kind: 'value', fact: 'monthlyIncome' });
    });
  }

  it('hundred and plain numbers still work at age and land', () => {
    expect(parseAnswer('age', '45', lexicon)).toEqual({ kind: 'value', fact: 'age', value: 45 });
    expect(parseAnswer('landAcres', '2 acres', lexicon)).toEqual({ kind: 'value', fact: 'landAcres', value: 2 });
    expect(parseAnswer('landAcres', 'one hundred', lexicon)).toEqual({ kind: 'value', fact: 'landAcres', value: 100 });
  });
});
