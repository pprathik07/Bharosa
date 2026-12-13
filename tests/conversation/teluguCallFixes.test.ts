/**
 * @name teluguCallFixes.test.ts
 * @functionality Fixes from the owner's Telugu call of 13 Dec: reversed ration-card answer (D96), read-back go-ahead phrases (D97), a short read-back retry (D98), the children count said twice (D99), "ఎవరు లేరు" staying refused at marital status (D52), the owner's widow words (D101), their recogniser spellings (D102), options after an unclear marital answer (D103) and "వివాహం అయిపోయింది" as married (D117).
 * @layer test
 * @see docs/decisions.md D52, D96-D99, D101-D103, D105-D108, D117
 */
import { describe, expect, it } from 'vitest';
import { parseAnswer } from '../../src/conversation/confirmAnswer';
import { caseContext } from '../../src/testcases/context';
import { reduce } from '../../src/conversation/machine';
import type { SessionState } from '../../src/conversation/state';
import { machineContext, spokenKeys, startedWith, typed } from '../../src/testcases/session';
import { smoothEffects } from '../../src/conversation/smoothLines';

const { lexicon } = caseContext();
const ctx = machineContext();
const TE_ANSWERS = ['మా ఆయన చనిపోయారు, ఇద్దరు పిల్లలు', 'ముప్పై ఐదు', 'వితంతువుని', 'ఇద్దరు పిల్లలు, పది, ఏడు', 'భూమి లేదు', 'ఆరు వేలు', 'రేషన్ కార్డు ఉంది'];
const EN_ANSWERS = ["My husband passed away last year, I have two children, I work in people's homes", '35', 'widowed', 'two children aged 10 and 8', 'no land', '6000', 'I have a ration card'];
const atReadback = (answers: readonly string[]): SessionState => {
  const state = startedWith(...answers).state;
  expect(state.state).toBe('READBACK');
  return state;
};

describe('reversed ration-card answer (D96)', () => {
  it('"లేదు నా దగ్గర" means no card', () => {
    expect(parseAnswer('rationCard', 'లేదు నా దగ్గర', lexicon)).toEqual({ kind: 'value', fact: 'rationCard', value: false });
    expect(parseAnswer('rationCard', 'నా దగ్గర లేదు', lexicon)).toEqual({ kind: 'value', fact: 'rationCard', value: false });
  });

  it('a bare "లేదు" is still refused, and "ఉంది నా దగ్గర" was not added', () => {
    expect(parseAnswer('rationCard', 'లేదు', lexicon)).toEqual({ kind: 'invalid' });
    expect(parseAnswer('rationCard', 'ఉంది నా దగ్గర', lexicon).kind).not.toBe('value');
  });
});

describe('read-back go-ahead inside a longer reply (D97)', () => {
  it("the owner's sentence moves to the results and changes no fact", () => {
    const before = atReadback(TE_ANSWERS);
    const after = reduce(before, typed('ఏం లేదు అంతా సరిగానే ఉంది. next ఏంటి?'), ctx).state;
    expect(after.results).not.toBeNull();
    expect(after.facts).toEqual(before.facts);
  });

  it.each(['అంతా సరిగానే ఉంది', 'సరిగానే ఉంది అండి', 'ok next'])('"%s" goes ahead', (reply) => {
    expect(reduce(atReadback(TE_ANSWERS), typed(reply), ctx).state.results).not.toBeNull();
  });

  it('"next" in English goes ahead, as a whole word only', () => {
    expect(reduce(atReadback(EN_ANSWERS), typed('ok what is next'), ctx).state.results).not.toBeNull();
    expect(reduce(atReadback(EN_ANSWERS), typed('nextday'), ctx).state.results).toBeNull();
  });

  it('"not all right" and a negated phrase do not go ahead', () => {
    for (const reply of ['అంతా సరిగా లేదు', 'సరిగానే ఉంది కాదు', 'not next']) expect(reduce(atReadback(TE_ANSWERS), typed(reply), ctx).state.results, reply).toBeNull();
  });

  it('a bare "లేదు" or "no" still asks which one is wrong', () => {
    expect(spokenKeys(reduce(atReadback(TE_ANSWERS), typed('లేదు'), ctx).effects)).toEqual(['readback_which']);
    expect(spokenKeys(reduce(atReadback(EN_ANSWERS), typed('no'), ctx).effects)).toEqual(['readback_which']);
  });

  it('a correction in the same sentence is a correction first', () => {
    const after = reduce(atReadback(TE_ANSWERS), typed('వయసు నలభై, అంతా సరిగానే ఉంది'), ctx).state;
    expect(after.state).toBe('READBACK');
    expect(after.results).toBeNull();
    expect(after.facts.age).toMatchObject({ status: 'confirmed', value: 40 });
  });

  it('"next" is not an answer anywhere else', () => {
    expect(parseAnswer('age', 'next', lexicon).kind).toBe('invalid');
    expect(parseAnswer('rationCard', 'next', lexicon).kind).toBe('invalid');
  });
});

describe('shorter read-back retry (D98)', () => {
  it('an unclear reply gets the short retry, not the whole prompt again', () => {
    const next = reduce(atReadback(EN_ANSWERS), typed('banana'), ctx);
    expect(spokenKeys(next.effects)).toEqual(['reask_rephrase', 'readback_retry']);
    expect(next.state.state).toBe('READBACK');
  });

  it('the first prompt and the prompt after a correction stay the full prompt', () => {
    const first = startedWith(...EN_ANSWERS);
    expect(spokenKeys(first.turns.at(-1) ?? []).at(-1)).toBe('readback_prompt');
    expect(spokenKeys(reduce(first.state, typed('age 40'), ctx).effects)).toEqual(['revised_ack', 'readback_prompt']);
  });

  it('no acknowledgement is put before the retry', () => {
    const next = reduce(atReadback(EN_ANSWERS), typed('banana'), ctx);
    expect(spokenKeys(smoothEffects(next.effects, ctx.phrase, 'en'))).toEqual(['reask_rephrase', 'readback_retry']);
  });
});

describe('children count said twice (D99)', () => {
  const atChildren = (...answers: string[]): SessionState => {
    const state = startedWith(...answers).state;
    expect(state.currentFact).toBe('children');
    return state;
  };

  it.each([
    ['en', ['My husband passed away, I work in people homes', '35', 'widowed'], '2 children', 'two children', '15, 17'],
    ['te', ['మా ఆయన చనిపోయారు, నేను పని చేస్తాను', 'ముప్పై ఐదు', 'వితంతువుని'], '2 పిల్లలు', 'ఇద్దరు పిల్లలు', '15, 17'],
  ])('%s: the second identical count gets the example line, and the ages still complete it', (_lang, answers, first, second, ages) => {
    const once = reduce(atChildren(...answers), typed(first), ctx);
    expect(spokenKeys(once.effects)).toEqual(['reask_child_ages']);
    const twice = reduce(once.state, typed(second), ctx);
    expect(spokenKeys(twice.effects)).toEqual(['reask_child_ages_example']);
    expect(twice.state.consecutiveFailures).toBe(once.state.consecutiveFailures);
    const done = reduce(twice.state, typed(ages), ctx).state;
    expect(done.facts.children).toMatchObject({ status: 'confirmed', value: { count: 2, ages: [15, 17] } });
  });

  it('one child said twice keeps the one-child line (the example names two ages)', () => {
    const once = reduce(atChildren('My husband passed away, I work in people homes', '35', 'widowed'), typed('1 child'), ctx);
    expect(spokenKeys(once.effects)).toEqual(['reask_child_age_one']);
    expect(spokenKeys(reduce(once.state, typed('1 child'), ctx).effects)).not.toContain('reask_child_ages_example');
  });
});

describe('"nobody" is not a marital status (D52)', () => {
  it('"ఎవరు లేరు" at the marital question is refused', () => {
    expect(parseAnswer('maritalStatus', 'ఎవరు లేరు', lexicon).kind).toBe('invalid');
  });
});

describe("the owner's widow words (D101, D105)", () => {
  it.each(['విధవరాలు', 'విధవరాలిని', 'vidhavaralu', 'vidavaralini', 'vidavaralu', 'నేను విధవరాలిని', 'విదవరాలు', 'మా ఆయన చనిపోయారు'])('"%s" is widowed', (text) => {
    expect(parseAnswer('maritalStatus', text, lexicon)).toEqual({ kind: 'value', fact: 'maritalStatus', value: 'widowed' });
  });
});

describe('recogniser spellings of the widow word (D102)', () => {
  it.each(['మా ఆయన చడిపోయారు. So విదేవరాలి.', 'విదవరాలు.', 'విధవా', 'విధేవురాలు అంటే అర్థం కాదా?', 'వితంతువురాలిని'])('"%s" is widowed', (text) => {
    expect(parseAnswer('maritalStatus', text, lexicon)).toEqual({ kind: 'value', fact: 'maritalStatus', value: 'widowed' });
  });

  it('a word that only looks close is not widowed, and an unknown answer is still refused', () => {
    expect(parseAnswer('maritalStatus', 'విదేశం', lexicon).kind).toBe('invalid');
    expect(parseAnswer('maritalStatus', 'ఏం options ఉన్నాయి?', lexicon).kind).toBe('invalid');
  });
});

describe('options after an unclear marital answer (D103)', () => {
  const atMarital = (...answers: string[]): SessionState => {
    const state = startedWith(...answers).state;
    expect(state.currentFact).toBe('maritalStatus');
    return state;
  };

  it('an answer with no status gets the options, not the same open question', () => {
    const next = reduce(atMarital('ఆయన చనిపోయి 1 year అవుతుంది', '65'), typed('ఏం options ఉన్నాయి?'), ctx);
    expect(spokenKeys(next.effects)).toEqual(['reask_rephrase', 'reask_marital_options']);
    expect(next.state.currentFact).toBe('maritalStatus');
  });

  it('every option it names is understood', () => {
    for (const lang of ['te', 'hi', 'en'] as const) {
      const words = ctx.phrase('reask_marital_options', lang).text.replace(/^You can say: /, '').split(/,| or /).map((w) => w.replace(/[.।]/g, '').trim()).filter(Boolean);
      expect(words.length, lang).toBe(5);
      for (const word of words) expect(parseAnswer('maritalStatus', word, lexicon).kind, `${lang}: ${word}`).toBe('value');
    }
  });

  it('two statuses at once still asks for one (unchanged)', () => {
    const next = reduce(atMarital("My husband passed away, I work in people's homes", '35'), typed('Married and widowed'), ctx);
    expect(spokenKeys(next.effects)).toEqual(['reask_one', 'ask_maritalStatus']);
  });
});

describe('plural magnitude words need a number (D106)', () => {
  it.each(['లక్షా జాగూరు వేలు.', 'వేలు', 'లక్షలు', 'thousands'])('"%s" is asked again', (text) => {
    expect(parseAnswer('monthlyIncome', text, lexicon).kind).toBe('invalid');
  });

  it.each([['లక్షా యాభై వేలు', 150000], ['లక్ష యాభై వేలు', 150000], ['పది వేలు', 10000], ['10 వేలు', 10000], ['వెయ్యి', 1000], ['లక్ష', 100000], ['రెండు లక్షలు', 200000]] as const)('"%s" is %d', (text, value) => {
    expect(parseAnswer('monthlyIncome', text, lexicon)).toEqual({ kind: 'value', fact: 'monthlyIncome', value });
  });
});

describe('more ways to go ahead at the read-back (D107)', () => {
  it.each(['ముందుకు కొనసాగండి.', 'ముందుకి వెళ్ళండి.', 'నెక్స్ట్ ఏంటి ఇప్పుడు?'])('"%s" goes to the results', (reply) => {
    expect(reduce(atReadback(TE_ANSWERS), typed(reply), ctx).state.results).not.toBeNull();
  });
});

describe('correcting a confirmed answer during another question (D108)', () => {
  const atRation = (): SessionState => {
    const state = startedWith(...TE_ANSWERS.slice(0, 6)).state;
    expect(state.currentFact).toBe('rationCard');
    return state;
  };

  it('"నా ఆదాయం 1,50,000" at the ration question corrects the income and asks the ration question again', () => {
    const next = reduce(atRation(), typed('నా ఆదాయం 1,50,000.'), ctx);
    expect(next.state.facts.monthlyIncome).toMatchObject({ status: 'confirmed', value: 150000 });
    expect(spokenKeys(next.effects)).toEqual(['revised_ack', 'ask_rationCard']);
  });

  it("a relative's income is not taken as hers, and the same value changes nothing", () => {
    expect(reduce(atRation(), typed('మా ఆయన ఆదాయం 20000'), ctx).state.facts.monthlyIncome).toMatchObject({ value: 6000 });
    expect(spokenKeys(reduce(atRation(), typed('ఆదాయం 6000'), ctx).effects)).not.toContain('revised_ack');
  });
});

describe('"వివాహం అయిపోయింది" is married (D117)', () => {
  it('the owner\'s answer from the 13 Dec call is married', () => {
    expect(parseAnswer('maritalStatus', 'వివాహం అయిపోయింది', lexicon)).toEqual({ kind: 'value', fact: 'maritalStatus', value: 'married' });
  });

  it('the recogniser\'s misspelling from the same call is still refused, not guessed', () => {
    expect(parseAnswer('maritalStatus', 'విరాహం అయిపోయింది', lexicon).kind).not.toBe('value');
  });
});
