/**
 * @name standards.test.ts
 * @functionality Keeps the code standards true: every code file has an @name/@functionality header and stays under 450 lines.
 * @layer tests
 * @see AGENTS.md (Style)
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MAX_LINES = 450;
const HEADER_WITHIN = 8;
const CODE = /\.(ts|tsx|css|js|conf)$/;

// Paths that do not exist yet (an early phase commit) are skipped, not failed.
function codeFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return codeFiles(full);
    return CODE.test(name) ? [full] : [];
  });
}

const FILES = [
  ...codeFiles(join(ROOT, 'src')),
  ...codeFiles(join(ROOT, 'tests')),
  ...codeFiles(join(ROOT, 'docker')),
  join(ROOT, 'vite.config.ts'),
  join(ROOT, 'eslint.config.js'),
  join(ROOT, 'Dockerfile'),
  join(ROOT, 'docker-compose.yml'),
  join(ROOT, 'index.html'),
].filter((file) => existsSync(file));

describe('code standards', () => {
  it.each(FILES.map((f) => [relative(ROOT, f).replace(/\\/g, '/'), f] as const))('%s', (_, file) => {
    const lines = readFileSync(file, 'utf8').split('\n');
    const head = lines.slice(0, HEADER_WITHIN).join('\n');
    expect(head, 'header with @name').toContain('@name');
    expect(head, 'header with @functionality').toContain('@functionality');
    expect(lines.length, `under ${String(MAX_LINES)} lines`).toBeLessThan(MAX_LINES);
  });
});
