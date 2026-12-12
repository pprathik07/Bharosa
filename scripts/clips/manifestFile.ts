/**
 * @name manifestFile.ts
 * @functionality Reads, updates and writes public/clips/manifest.json for the clip scripts, and parses the --lang flag.
 * @layer scripts
 * @see docs/clips.md, docs/decisions.md D48
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { ClipEntry, ClipManifest } from '../../src/conversation/clips';
import { ClipManifestSchema } from '../../src/conversation/clips';
import type { Lang } from '../../src/domain/types';

export const MANIFEST_PATH = 'public/clips/manifest.json';
const COMMENT =
  'Pre-made speech clips (docs/clips.md, D48). Written by npm run clips:import / clips:generate; a Telugu speaker sets approved to true after listening.';

/** Unlike the app (which treats a bad manifest as "no clips"), the scripts fail loudly on one. */
export function readManifest(): ClipManifest {
  if (!existsSync(MANIFEST_PATH)) return { clips: [] };
  return ClipManifestSchema.parse(JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')));
}

/** Replaces the entry for the same key and language; a new file always starts unapproved. */
export function upsert(manifest: ClipManifest, entry: ClipEntry): ClipManifest {
  const rest = manifest.clips.filter((c) => !(c.key === entry.key && c.lang === entry.lang));
  return { clips: [...rest, entry] };
}

export function writeManifest(manifest: ClipManifest): void {
  writeFileSync(MANIFEST_PATH, `${JSON.stringify({ $comment: COMMENT, clips: manifest.clips }, null, 2)}\n`, 'utf8');
}

export function langArg(argv: readonly string[]): Lang {
  const value = argv[argv.indexOf('--lang') + 1];
  if (value === 'te' || value === 'hi' || value === 'en') return value;
  throw new Error('Pass --lang te, --lang hi or --lang en');
}
