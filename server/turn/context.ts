/**
 * @name context.ts
 * @functionality Builds the call's MachineContext (channel 'call') from the same validated data the web app uses; the only place on the call path that does.
 * @layer turnservice
 * @see docs/architecture.md (outside src), docs/decisions.md D46, D61
 */
import { readFileSync } from 'node:fs';
import type { ClipManifest } from '../../src/conversation/clips';
import { EMPTY_MANIFEST, readClipManifest } from '../../src/conversation/clips';
import type { MachineContext } from '../../src/conversation/machine';
import { phrase } from '../../src/conversation/phrases';
import { loadSchemes } from '../../src/domain/schemes';
import { loadLexicon } from '../../src/extraction/lexicon';
import { RuleBasedExtractor } from '../../src/extraction/ruleBasedExtractor';
import enLexicon from '../../data/lexicon/en.json';
import hiLexicon from '../../data/lexicon/hi.json';
import teLexicon from '../../data/lexicon/te.json';
import schemesJson from '../../data/schemes/telangana.json';

/** Throws on bad data: the turn service never starts on rules or words that failed validation. */
export function callContext(): MachineContext {
  const lexicon = loadLexicon([
    { fileName: 'data/lexicon/en.json', raw: enLexicon },
    { fileName: 'data/lexicon/te.json', raw: teLexicon },
    { fileName: 'data/lexicon/hi.json', raw: hiLexicon },
  ]);
  const { schemes } = loadSchemes(schemesJson, 'data/schemes/telangana.json');
  // The call only listens through the written rules: no model on the call path (D49).
  return { schemes, lexicon, extractor: new RuleBasedExtractor(lexicon), phrase, channel: 'call' };
}

/** A missing or broken manifest means no clips, never a failed call (D48). */
export function readClipsFile(path: string): ClipManifest {
  try {
    return readClipManifest(JSON.parse(readFileSync(path, 'utf8')));
  } catch {
    return EMPTY_MANIFEST;
  }
}
