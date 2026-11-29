/**
 * @name context.ts
 * @functionality Loads schemes, lexicons and fixtures once for the required cases.
 * @layer testcases
 * @see D26
 */
import type { Scheme } from '../domain/types';
import { loadSchemes } from '../domain/schemes';
import type { Lexicon } from '../extraction/lexicon';
import { loadLexicon } from '../extraction/lexicon';
import schemesJson from '../../data/schemes/telangana.json';
import enLexicon from '../../data/lexicon/en.json';
import teLexicon from '../../data/lexicon/te.json';
import hiLexicon from '../../data/lexicon/hi.json';
import modelOutput from '../../tests/fixtures/model-output.json';
import caseInputs from '../../tests/fixtures/case-inputs.json';

export interface CaseContext {
  schemes: readonly Scheme[];
  lexicon: Lexicon;
  extractorFixture: unknown;
  inputs: typeof caseInputs;
}

let cached: CaseContext | null = null;

export function caseContext(): CaseContext {
  cached ??= {
    schemes: loadSchemes(schemesJson, 'data/schemes/telangana.json').schemes,
    lexicon: loadLexicon([
      { fileName: 'data/lexicon/en.json', raw: enLexicon },
      { fileName: 'data/lexicon/te.json', raw: teLexicon },
      { fileName: 'data/lexicon/hi.json', raw: hiLexicon },
    ]),
    extractorFixture: modelOutput,
    inputs: caseInputs,
  };
  return cached;
}
