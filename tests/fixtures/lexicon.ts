/**
 * @name lexicon.ts
 * @functionality The merged en/te/hi lexicon for tests.
 * @layer tests (fixture)
 * @see D26
 */
import { loadLexicon } from '../../src/extraction/lexicon';
import type { Lexicon } from '../../src/extraction/lexicon';
import en from '../../data/lexicon/en.json';
import te from '../../data/lexicon/te.json';
import hi from '../../data/lexicon/hi.json';

export const LEXICON: Lexicon = loadLexicon([
  { fileName: 'en.json', raw: en },
  { fileName: 'te.json', raw: te },
  { fileName: 'hi.json', raw: hi },
]);
