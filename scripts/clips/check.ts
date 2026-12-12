/**
 * @name check.ts
 * @functionality `npm run clips:check -- --lang te`: lists missing, unapproved and stale clips and fails if any (a freeze gate, not part of npm test).
 * @layer scripts
 * @see docs/clips.md, docs/finale-plan.md
 */
import { existsSync } from 'node:fs';
import { CLIP_KEYS, clipTextHash } from '../../src/conversation/clips';
import { phrase } from '../../src/conversation/phrases';
import { langArg, readManifest } from './manifestFile';

const lang = langArg(process.argv);
const manifest = readManifest();
const problems: string[] = [];
for (const key of CLIP_KEYS) {
  const entry = manifest.clips.find((c) => c.key === key && c.lang === lang);
  if (entry === undefined) problems.push(`${key}: no clip`);
  else if (!existsSync(`public/clips/${entry.file}`)) problems.push(`${key}: file ${entry.file} not found`);
  else if (entry.textHash !== clipTextHash(phrase(key, lang).text)) problems.push(`${key}: stale (the phrase changed after recording)`);
  else if (!entry.approved) problems.push(`${key}: not approved yet`);
}
for (const problem of problems) console.error(`  ${problem}`);
console.info(`clips:check ${lang}: ${String(CLIP_KEYS.length - problems.length)} / ${String(CLIP_KEYS.length)} ready`);
if (problems.length > 0) process.exitCode = 1;
