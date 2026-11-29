/**
 * @name lexicon.test.ts
 * @functionality Tokenizer, phrase matching, masking, bare replies, lexicon loading errors.
 * @layer tests
 * @see docs/testing.md §4
 */
import { describe, expect, it } from 'vitest';
import { coveredBy, findPhrases, LexiconError, loadLexicon, maskSpans, tokenize } from '../../src/extraction/lexicon';
import en from '../../data/lexicon/en.json';
import { LEXICON } from '../fixtures/lexicon';

describe('tokenize', () => {
  it('splits words, numbers and punctuation, lowercases, keeps apostrophes inside words', () => {
    expect(tokenize("I don't know, 35yrs!")).toEqual([
      { kind: 'word', text: 'i' },
      { kind: 'word', text: "don't" },
      { kind: 'word', text: 'know' },
      { kind: 'break' },
      { kind: 'number', text: '35', value: 35 },
      { kind: 'word', text: 'yrs' },
      { kind: 'break' },
    ]);
  });

  it('keeps Telugu words with vowel signs whole', () => {
    expect(tokenize('ఇద్దరు పిల్లలు').map((t) => (t.kind === 'word' ? t.text : t.kind))).toEqual(['ఇద్దరు', 'పిల్లలు']);
  });

  it('treats curly apostrophes like straight ones', () => {
    expect(tokenize('don’t')).toEqual([{ kind: 'word', text: "don't" }]);
  });
});

describe('phrase matching', () => {
  it('matches whole tokens only', () => {
    expect(findPhrases(tokenize('stopped'), [['stop']])).toEqual([]);
    expect(findPhrases(tokenize('please stop now'), [['stop']])).toEqual([{ start: 1, end: 2 }]);
  });

  it('does not match across punctuation', () => {
    expect(findPhrases(tokenize('no, ration card'), [['no', 'ration', 'card']])).toEqual([]);
  });

  it('masking stops a negative phrase also counting as positive', () => {
    const tokens = tokenize("I don't have a ration card");
    const negative = findPhrases(tokens, LEXICON.rationCard.hasNot);
    expect(findPhrases(maskSpans(tokens, negative), LEXICON.rationCard.has)).toEqual([]);
  });

  it('coveredBy detects a bare reply', () => {
    const bare = [...LEXICON.groups.yes, ...LEXICON.groups.no, ...LEXICON.groups.ack];
    expect(coveredBy(tokenize('yes'), bare)).toBe(true);
    expect(coveredBy(tokenize('Yes, ok.'), bare)).toBe(true);
    expect(coveredBy(tokenize('yes I have a ration card'), bare)).toBe(false);
    expect(coveredBy(tokenize(''), bare)).toBe(false);
  });
});

describe('loadLexicon', () => {
  it('rejects a file with a missing group, naming the file and field', () => {
    const broken: Record<string, unknown> = { ...en };
    delete broken.optOut;
    expect(() => loadLexicon([{ fileName: 'broken.json', raw: broken }])).toThrow(LexiconError);
    expect(() => loadLexicon([{ fileName: 'broken.json', raw: broken }])).toThrow(/^broken\.json: optOut/);
  });

  it('rejects a number word with two values across files', () => {
    const other = { ...en, lang: 'hi', numbers: { units: { two: 3 }, multipliers: {} } };
    expect(() => loadLexicon([{ fileName: 'en.json', raw: en }, { fileName: 'other.json', raw: other }])).toThrow(/other\.json: number word 'two'/);
  });

  it('loads all three languages', () => {
    expect(LEXICON.langs).toEqual(['en', 'te', 'hi']);
  });
});
