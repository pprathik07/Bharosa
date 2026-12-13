/**
 * @name import.ts
 * @functionality `npm run clips:import -- --lang te`: copies a speaker's own recordings (recordings/<lang>/<key>.wav or .mp3) into public/clips/ and adds unapproved manifest entries.
 * @layer scripts
 * @see docs/clips.md, docs/decisions.md D48, D88
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { CLIP_KEYS, clipTextHash } from '../../src/conversation/clips';
import { phrase } from '../../src/conversation/phrases';
import { langArg, readManifest, upsert, writeManifest } from './manifestFile';
import { wavFormatProblem } from './wavFormat';

const lang = langArg(process.argv);
const from = `recordings/${lang}`;
mkdirSync(`public/clips/${lang}`, { recursive: true });

let manifest = readManifest();
const missing: string[] = [];
const refused: string[] = [];
for (const key of CLIP_KEYS) {
  // A phone recording is often mp3; both play in the browser and both match the manifest schema.
  const ext = ['wav', 'mp3'].find((e) => existsSync(`${from}/${key}.${e}`));
  if (ext === undefined) {
    missing.push(key);
    continue;
  }
  const source = `${from}/${key}.${ext}`;
  // The call plays mono 16-bit PCM only; anything else would be skipped there without a word (D88).
  const problem = ext === 'wav' ? wavFormatProblem(readFileSync(source)) : null;
  if (problem !== null) {
    refused.push(`  refused ${source}: ${problem}. Save it again as mono, 16-bit WAV.`);
    continue;
  }
  const file = `${lang}/${key}.${ext}`;
  copyFileSync(source, `public/clips/${file}`);
  manifest = upsert(manifest, { key, lang, file, textHash: clipTextHash(phrase(key, lang).text), source: 'human', approved: false });
}
writeManifest(manifest);
const imported = CLIP_KEYS.length - missing.length - refused.length;
console.info(`clips:import ${lang}: ${String(imported)} imported (unapproved), ${String(refused.length)} refused, ${String(missing.length)} missing`);
for (const line of refused) console.error(line);
for (const key of missing) console.info(`  missing ${from}/${key}.wav (or .mp3)`);
if (refused.length > 0) process.exitCode = 1;
