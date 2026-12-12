/**
 * @name generate.ts
 * @functionality `npm run clips:generate -- --lang te`: asks Cartesia for each fixed line with the owner's own key and voice, saves WAVs, adds unapproved manifest entries.
 * @layer scripts
 * @see docs/clips.md, docs/decisions.md D47, D48
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { loadEnvFile } from '../../server/envFile';
import { CLIP_KEYS, clipTextHash } from '../../src/conversation/clips';
import { phrase } from '../../src/conversation/phrases';
import { langArg, readManifest, upsert, writeManifest } from './manifestFile';

const CARTESIA_URL = 'https://api.cartesia.ai/tts/bytes';

// Model and API version are owner settings confirmed in the spike (docs/spike-report.md), not guessed here.
function required(name: string): string {
  const value = process.env[name] ?? '';
  if (value === '') throw new Error(`${name} is not set in server/.env (see the key table in docs/voice-call.md)`);
  return value;
}

async function synthesize(text: string, lang: string, voice: string): Promise<Buffer> {
  const response = await fetch(CARTESIA_URL, {
    method: 'POST',
    headers: { 'X-API-Key': required('CARTESIA_API_KEY'), 'Cartesia-Version': required('CARTESIA_VERSION'), 'content-type': 'application/json' },
    body: JSON.stringify({
      model_id: required('CARTESIA_MODEL'),
      transcript: text,
      voice: { mode: 'id', id: voice },
      language: lang,
      output_format: { container: 'wav', encoding: 'pcm_s16le', sample_rate: 24000 },
    }),
  });
  // Only the status is printed: a response body could echo the request.
  if (!response.ok) throw new Error(`Cartesia answered ${String(response.status)}`);
  return Buffer.from(await response.arrayBuffer());
}

async function main(): Promise<void> {
  loadEnvFile('server/.env');
  const lang = langArg(process.argv);
  const voice = required(`CARTESIA_VOICE_${lang.toUpperCase()}`);
  mkdirSync(`public/clips/${lang}`, { recursive: true });
  let manifest = readManifest();
  for (const key of CLIP_KEYS) {
    const text = phrase(key, lang).text;
    const file = `${lang}/${key}.wav`;
    writeFileSync(`public/clips/${file}`, await synthesize(text, lang, voice));
    manifest = upsert(manifest, { key, lang, file, textHash: clipTextHash(text), source: 'cartesia', approved: false });
    console.info(`  ${key}`);
  }
  writeManifest(manifest);
  console.info(`clips:generate ${lang}: ${String(CLIP_KEYS.length)} clips written, all unapproved until a speaker listens`);
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'clips:generate failed');
  process.exitCode = 1;
});
