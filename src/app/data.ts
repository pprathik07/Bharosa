/**
 * @name data.ts
 * @functionality Loads and validates scheme and lexicon JSON at start-up; never throws.
 * @layer app (UI)
 * @see D26
 */
import { DataValidationError, loadSchemes } from '../domain/schemes';
import type { Scheme } from '../domain/types';
import type { Lexicon } from '../extraction/lexicon';
import { LexiconError, loadLexicon } from '../extraction/lexicon';
import schemesJson from '../../data/schemes/telangana.json';
import enLexicon from '../../data/lexicon/en.json';
import teLexicon from '../../data/lexicon/te.json';
import hiLexicon from '../../data/lexicon/hi.json';

export type AppData = { ok: true; schemes: readonly Scheme[]; lexicon: Lexicon } | { ok: false; problems: string[] };

/** Validates every data file at start-up; the conversation never runs on bad data (architecture.md, failure domains). */
export function loadAppData(): AppData {
  try {
    return {
      ok: true,
      schemes: loadSchemes(schemesJson, 'data/schemes/telangana.json').schemes,
      lexicon: loadLexicon([
        { fileName: 'data/lexicon/en.json', raw: enLexicon },
        { fileName: 'data/lexicon/te.json', raw: teLexicon },
        { fileName: 'data/lexicon/hi.json', raw: hiLexicon },
      ]),
    };
  } catch (error) {
    if (error instanceof DataValidationError) return { ok: false, problems: error.issues.map((i) => `${error.fileName}: ${i.field}: ${i.message}`) };
    if (error instanceof LexiconError) return { ok: false, problems: [error.message] };
    // Anything else is still shown on the blocking screen rather than crashing the page.
    return { ok: false, problems: [error instanceof Error ? error.message : String(error)] };
  }
}
