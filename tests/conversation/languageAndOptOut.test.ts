/**
 * @name languageAndOptOut.test.ts
 * @functionality Language detection and stop-word (with negation) tests.
 * @layer tests
 * @see docs/conversation-flow.md §3-4
 */
import { describe, expect, it } from 'vitest';
import { detectLanguage } from '../../src/conversation/language';
import { isOptOut } from '../../src/conversation/optOut';
import { LEXICON } from '../fixtures/lexicon';

describe('detectLanguage', () => {
  it.each([
    ['మా ఆయన చనిపోయారు', 'en', 'te'],
    ['నేను widow, ఇద్దరు పిల్లలు ఉన్నారు', 'en', 'te'],
    ['मेरे पति नहीं रहे', 'te', 'hi'],
    ['I have two children', 'te', 'en'],
    ['35', 'te', 'te'],
    ['6000', 'hi', 'hi'],
    ['', 'en', 'en'],
    ['ab అ ఆ', 'hi', 'hi'],
  ] as const)('%s (previous %s) -> %s', (text, previous, expected) => {
    expect(detectLanguage(text, previous)).toBe(expected);
  });
});

describe('isOptOut', () => {
  it.each(['stop', 'Stop!', 'please stop now', 'వద్దు', 'ఆపండి', 'मत करो', 'रुको', 'बंद करो'])('%s stops', (text) => {
    expect(isOptOut(text, LEXICON)).toBe(true);
  });

  it.each(["don't stop", 'do not stop', 'never stop', 'stopped', 'non-stop work', 'I have two children', 'मत रुको'])('%s does not stop', (text) => {
    expect(isOptOut(text, LEXICON)).toBe(false);
  });
});
