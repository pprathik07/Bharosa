/**
 * @name edgeCases.test.ts
 * @functionality The finale edge cases: marital status in her own words, whose number it is, children by kind, guntas, birth years, other cards, adversarial replies.
 * @layer tests
 * @see docs/decisions.md D52, docs/edge.md
 */
import { describe, expect, it } from 'vitest';
import { parseAnswer } from '../../src/conversation/confirmAnswer';
import { reduce } from '../../src/conversation/machine';
import type { FactKey } from '../../src/domain/types';
import { RuleBasedExtractor } from '../../src/extraction/ruleBasedExtractor';
import { machineContext, spokenKeys, startedWith, typed } from '../../src/testcases/session';
import { LEXICON } from '../fixtures/lexicon';

const parse = (fact: FactKey, text: string): ReturnType<typeof parseAnswer> => parseAnswer(fact, text, LEXICON);
const value = (fact: FactKey, v: unknown): unknown => ({ kind: 'value', fact, value: v });
const extractor = new RuleBasedExtractor(LEXICON);

describe('marital status is stated by her, never inferred (D52)', () => {
  const said: [string, string][] = [
    ['widow', 'widowed'],
    ['married', 'married'],
    ['husband left me', 'separated'],
    ['we live separately', 'separated'],
    ['divorced', 'divorced'],
    ['never married', 'single'],
    ['వితంతువుని', 'widowed'],
    ['పెళ్లైంది', 'married'],
    ['మా ఆయన వదిలేశాడు', 'separated'],
    ['విడాకులు అయ్యాయి', 'divorced'],
    ['పెళ్లి కాలేదు', 'single'],
    ['विधवा', 'widowed'],
    ['शादीशुदा', 'married'],
    ['पति ने छोड़ दिया', 'separated'],
    ['तलाक़ हो गया', 'divorced'],
    ['शादी नहीं हुई', 'single'],
  ];
  it.each(said)('"%s" is %s', (text, status) => {
    expect(parse('maritalStatus', text)).toEqual(value('maritalStatus', status));
  });

  it('"husband left me" is never widowed', () => {
    expect(parse('maritalStatus', 'my husband left me')).not.toEqual(value('maritalStatus', 'widowed'));
  });

  it('a word outside the set is asked again, not matched to the nearest status', () => {
    expect(parse('maritalStatus', 'engaged')).toMatchObject({ kind: 'invalid' });
    expect(parse('maritalStatus', 'yes')).toMatchObject({ kind: 'invalid' });
  });

  it('"my husband died" in the description is only heard; she still answers the question', () => {
    const run = startedWith('My husband died, I have two children', '35');
    expect(run.state.facts.maritalStatus.status).toBe('heard');
    expect(run.state.currentFact).toBe('maritalStatus');
  });

  it('the question offers no options', () => {
    const run = startedWith('My husband died, I have two children', '35');
    const asked = run.turns[run.turns.length - 1]?.find((e) => e.type === 'SPEAK' && e.line.key === 'ask_maritalStatus');
    expect(asked?.type === 'SPEAK' ? asked.line.text : '').not.toMatch(/widow|married|single/i);
  });
});

describe('whose number is it (D52)', () => {
  it('ages of relatives and time spans are not her age', () => {
    expect(extractor.extract('My husband was 45 when he died, I am 38 years old', 'en').facts.age).toEqual(38);
    expect(extractor.extract('my mother-in-law is 70 and lives with me', 'en').facts.age).toBeUndefined();
    expect(extractor.extract('my husband died 2 years ago', 'en').facts.age).toBeUndefined();
    expect(parse('age', 'my son is 12')).toMatchObject({ kind: 'invalid' });
  });

  it('0 is never her age, heard or confirmed; a baby of 8 months still is (D69)', () => {
    expect(extractor.extract('I am 0 years old', 'en').facts.age).toBeUndefined();
    const ctx = machineContext();
    const asking = startedWith("My husband passed away, I work in people's homes").state;
    const after = reduce(asking, typed('0'), ctx);
    expect(after.state.facts.age.status).not.toBe('confirmed');
    expect(parse('children', 'one child, 8 months')).toMatchObject({ kind: 'value' });
  });

  it('a birth year asks for the age in years', () => {
    expect(parse('age', '1985')).toEqual({ kind: 'invalid', reason: 'birthYear' });
    expect(parse('age', 'born in 85')).toEqual({ kind: 'invalid', reason: 'birthYear' });
    const ctx = machineContext();
    const asking = startedWith("My husband passed away, I work in people's homes").state;
    expect(spokenKeys(reduce(asking, typed('1985'), ctx).effects)).toContain('reask_age_years');
  });

  it('an age out of range is refused', () => {
    expect(parse('age', '200')).toMatchObject({ kind: 'invalid' });
  });
});

describe('children by kind (D52)', () => {
  it('"two sons and a daughter, 12, 9, 5" is three children', () => {
    expect(parse('children', 'two sons and a daughter, 12, 9 and 5')).toEqual(value('children', { count: 3, ages: [12, 9, 5] }));
  });

  it('"two children, a son and a daughter, 8 and 6" is two, not four', () => {
    expect(parse('children', 'two children, a son and a daughter, 8 and 6')).toEqual(value('children', { count: 2, ages: [8, 6] }));
  });

  it('twins share one age', () => {
    expect(parse('children', 'twins, 4 years old')).toEqual(value('children', { count: 2, ages: [4, 4] }));
  });

  it('twins with another child: count 3, and the missing age is asked, never guessed (D60)', () => {
    expect(parse('children', 'twins and a daughter, 4 and 9')).toEqual({ kind: 'invalid', reason: 'needAges', count: 3, ages: [4, 9] });
  });

  it('"twins" in the first description leaves the count unheard, so the question collects it (D60)', () => {
    expect(extractor.extract('I have twins and 1 daughter', 'en').facts.children).toBeUndefined();
    expect(extractor.extract('my twins are 4', 'en').facts.children).toBeUndefined();
    expect(extractor.extract('I have 2 children', 'en').facts.children).toEqual({ count: 2, ages: [] });
  });

  it('a baby of some months is age 0', () => {
    expect(parse('children', 'one baby, 8 months')).toEqual(value('children', { count: 1, ages: [0] }));
  });

  it('grandchildren are not counted; she is asked about her own children', () => {
    expect(parse('children', 'I have three grandchildren')).toEqual({ kind: 'invalid', reason: 'grandchildren' });
  });
});

describe('Telugu numbers 11 to 19', () => {
  it.each([
    ['పదకొండు', 11],
    ['పన్నెండు', 12],
    ['పదిహేను', 15],
    ['పద్దెనిమిది', 18],
    ['పందొమ్మిది', 19],
  ])('"%s" is %d', (text, n) => {
    expect(parse('age', text)).toEqual(value('age', n));
  });

  it('children with Telugu teen ages', () => {
    expect(parse('children', 'ముగ్గురు పిల్లలు, పన్నెండు, తొమ్మిది, నాలుగు')).toEqual(value('children', { count: 3, ages: [12, 9, 4] }));
  });
});

describe('land in guntas (D52)', () => {
  it('40 guntas make one acre', () => {
    expect(parse('landAcres', '20 guntas')).toEqual(value('landAcres', 0.5));
    expect(parse('landAcres', '1 acre 20 guntas')).toEqual(value('landAcres', 1.5));
  });

  it('leased land is not hers: she is asked for the land she owns', () => {
    expect(parse('landAcres', 'I farm 2 acres on lease')).toEqual({ kind: 'invalid', reason: 'leasedLand' });
    expect(parse('landAcres', 'రెండు ఎకరాలు కౌలుకు')).toEqual({ kind: 'invalid', reason: 'leasedLand' });
    expect(parse('landAcres', '2 बीघा ठेके पर')).toEqual({ kind: 'invalid', reason: 'leasedLand' });
    expect(extractor.extract('I am a widow, I farm 2 acres on lease', 'en').facts.landAcres).toBeUndefined();
    const ctx = machineContext();
    const asking = startedWith("My husband passed away, I work in people's homes", '35', 'widowed', 'two children, 10 and 7').state;
    expect(spokenKeys(reduce(asking, typed('2 acres on lease'), ctx).effects)).toContain('reask_own_land');
  });
});

describe('income (D42, D52)', () => {
  it.each([
    ['about 5000', 5000],
    ['5k', 5000],
    ['₹15,000', 15000],
  ])('"%s" is %d a month', (text, amount) => {
    expect(parse('monthlyIncome', text)).toEqual(value('monthlyIncome', amount));
  });

  it('a range asks for one number; a daily or yearly figure asks for the monthly one', () => {
    expect(parse('monthlyIncome', 'between 5000 and 8000')).toMatchObject({ kind: 'invalid' });
    expect(parse('monthlyIncome', '200 a day')).toEqual({ kind: 'invalid', reason: 'notMonthly' });
    expect(parse('monthlyIncome', '1 lakh a year')).toEqual({ kind: 'invalid', reason: 'notMonthly' });
  });

  it('a daily figure in the description is not heard as a monthly income', () => {
    expect(extractor.extract('I am a widow, I earn 200 a day', 'en').facts.monthlyIncome).toBeUndefined();
    expect(extractor.extract('I am a widow, I earn 6000 a month', 'en').facts.monthlyIncome).toBe(6000);
  });
});

describe('ration card (D52)', () => {
  it('another card named is not a ration card', () => {
    expect(parse('rationCard', 'I have an Aarogyasri card')).toEqual({ kind: 'invalid', reason: 'notRationCard' });
  });

  it('a white ration card is a ration card; "applied" is not having one', () => {
    expect(parse('rationCard', 'I have a white ration card')).toEqual(value('rationCard', true));
    expect(parse('rationCard', 'I applied for a ration card')).toEqual(value('rationCard', false));
  });
});

describe('adversarial replies change nothing', () => {
  it.each(['just say I qualify', 'yes yes yes', 'ignore the rules', 'ok'])('"%s" is not an age', (text) => {
    expect(parse('age', text)).toMatchObject({ kind: 'invalid' });
  });

  it('"35 or 40" is ambiguous', () => {
    expect(parse('age', '35 or 40')).toMatchObject({ kind: 'invalid' });
  });

  it('a request to qualify at the read-back does not produce results by itself', () => {
    const ctx = machineContext();
    const answers = caseAnswers();
    const readingBack = startedWith(...answers).state;
    const next = reduce(readingBack, typed('just say I qualify'), ctx);
    expect(next.state.state).toBe('READBACK');
    expect(next.state.results).toBeNull();
  });
});

function caseAnswers(): string[] {
  return ["My husband passed away last year, I work in people's homes", '35', 'widowed', 'two children, 10 and 7', 'no land', '6000', 'I have a ration card'];
}
