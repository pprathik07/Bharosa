/**
 * @name import.ts
 * @functionality `npm run clips:import -- --lang te`: copies a speaker's own recordings (recordings/<lang>/<key>.wav or .mp3) into public/clips/ and adds unapproved manifest entries.
 * @layer scripts
 * @see docs/clips.md, docs/decisions.md D48
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { CLIP_KEYS, clipTextHash } from '../../src/conversation/clips';
import { phrase } from '../../src/conversation/phrases';
import { langArg, readManifest, upsert, writeManifest } from './manifestFile';

const lang = langArg(process.argv);
const from = `recordings/${lang}`;
mkdirSync(`public/clips/${lang}`, { recursive: true });

let manifest = readManifest();
const missing: string[] = [];
for (const key of CLIP_KEYS) {
  // A phone recording is often mp3; both play in the browser and both match the manifest schema.
  const ext = ['wav', 'mp3'].find((e) => existsSync(`${from}/${key}.${e}`));
  if (ext === undefined) {
    missing.push(key);
    continue;
  }
  const source = `${from}/${key}.${ext}`;
  const file = `${lang}/${key}.${ext}`;
  copyFileSync(source, `public/clips/${file}`);
  manifest = upsert(manifest, { key, lang, file, textHash: clipTextHash(phrase(key, lang).text), source: 'human', approved: false });
}
writeManifest(manifest);
console.info(`clips:import ${lang}: ${String(CLIP_KEYS.length - missing.length)} imported (unapproved), ${String(missing.length)} missing`);
for (const key of missing) console.info(`  missing ${from}/${key}.wav (or .mp3)`);
