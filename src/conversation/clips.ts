/**
 * @name clips.ts
 * @functionality Pre-made speech clips: which fixed lines may be clipped, the text hash, the manifest shape, and the all-or-nothing choice per turn.
 * @layer conversation (pure)
 * @see docs/clips.md, docs/decisions.md D48
 */
import { z } from 'zod';
import type { PhraseKey, SpokenLine } from '../domain/outputs';
import { PHRASE_KEYS } from '../domain/outputs';

/** Lines with no number and no name, in call order. Anything else is spoken live or shown as text (D20, D48). */
export const CLIP_KEYS = [
  'call_disclosure',
  'greeting',
  'ask_age',
  'ask_maritalStatus',
  'ask_children',
  'ask_landAcres',
  'ask_monthlyIncome',
  'ask_rationCard',
  'reask_value',
  'reask_rephrase',
  'reask_one',
  'reask_monthly',
  'low_confidence',
  'skip_ack',
  'readback_intro',
  'readback_prompt',
  'readback_which',
  'sms_offer',
  'sms_shown',
  'opt_out_ack',
  'goodbye',
] as const satisfies readonly PhraseKey[];

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** FNV-1a over the UTF-8 bytes: a changed phrase gets a new hash, so its old clip stops playing. */
export function clipTextHash(text: string): string {
  let hash = FNV_OFFSET;
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= byte;
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return `fnv1a-${hash.toString(16).padStart(8, '0')}`;
}

const isPhraseKey = (value: string): value is PhraseKey => (PHRASE_KEYS as readonly string[]).includes(value);

export const ClipEntrySchema = z
  .object({
    key: z.string().refine(isPhraseKey, { message: 'not a phrase key' }),
    lang: z.enum(['te', 'hi', 'en']),
    // A plain relative path under public/clips: no "..", no leading slash, no URL.
    file: z.string().regex(/^(te|hi|en)\/[a-z_]+\.(wav|mp3)$/),
    textHash: z.string().regex(/^fnv1a-[0-9a-f]{8}$/),
    source: z.enum(['human', 'cartesia']),
    approved: z.boolean(),
  })
  .strict();
export type ClipEntry = z.infer<typeof ClipEntrySchema>;

export const ClipManifestSchema = z.object({ $comment: z.string().optional(), clips: z.array(ClipEntrySchema) }).strict();
export type ClipManifest = z.infer<typeof ClipManifestSchema>;

export const EMPTY_MANIFEST: ClipManifest = { clips: [] };

/** Clips are optional: a missing or broken manifest means "no clips", never a broken call. */
export function readClipManifest(raw: unknown): ClipManifest {
  const parsed = ClipManifestSchema.safeParse(raw);
  return parsed.success ? parsed.data : EMPTY_MANIFEST;
}

export function approvedClip(line: SpokenLine, manifest: ClipManifest): ClipEntry | null {
  if (!(CLIP_KEYS as readonly string[]).includes(line.key) || line.fallbackLanguageUsed) return null;
  const hash = clipTextHash(line.text);
  return manifest.clips.find((c) => c.approved && c.key === line.key && c.lang === line.lang && c.textHash === hash) ?? null;
}

/** The clips for a whole turn, or null if any line lacks one: she never hears one turn in two voices. */
export function clipsForTurn(lines: readonly SpokenLine[], manifest: ClipManifest): ClipEntry[] | null {
  if (lines.length === 0) return null;
  const clips: ClipEntry[] = [];
  for (const line of lines) {
    const clip = approvedClip(line, manifest);
    if (clip === null) return null;
    clips.push(clip);
  }
  return clips;
}
