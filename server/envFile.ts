/**
 * @name envFile.ts
 * @functionality Reads KEY=VALUE pairs from a git-ignored .env file into process.env, never overriding a value already set.
 * @layer server (optional, keys live here only)
 * @see docs/decisions.md D2, D44
 */
import { existsSync, readFileSync } from 'node:fs';

/** Parses .env text: comments and blank lines are skipped; surrounding quotes are removed. */
export function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    out[line.slice(0, eq).trim()] = line
      .slice(eq + 1)
      .trim()
      .replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

/** A missing file is fine: every key is optional (D2). Empty values count as unset. */
export function loadEnvFile(path: string): void {
  if (!existsSync(path)) return;
  for (const [key, value] of Object.entries(parseEnv(readFileSync(path, 'utf8')))) {
    if (value !== '' && (process.env[key] ?? '') === '') process.env[key] = value;
  }
}
