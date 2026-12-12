/**
 * @name scanRules.test.ts
 * @functionality The repo scan catches key shapes, UUID-like voice IDs and denylisted names, and skips lock files.
 * @layer tests
 * @see docs/decisions.md D44, docs/edge.md N12
 */
import { describe, expect, it } from 'vitest';
import { findSecrets, parseDenylist } from '../scripts/scanRules';

// Built by joining pieces so this test file never holds a key-shaped line itself.
const join = (...parts: string[]): string => parts.join('');

describe('findSecrets', () => {
  it.each([
    ['Google', join('AI', 'za', 'B'.repeat(33))],
    ['Anthropic', join('sk-', 'ant-', 'a'.repeat(20))],
    ['Cartesia', join('sk_', 'car_', 'b'.repeat(16))],
    ['voice ID', join('1234abcd', '-', 'ab12', '-', 'cd34', '-', 'ef56', '-', '1234567890ab')],
    ['assigned secret', join('apiKey', ' = "', 'Q'.repeat(24), '"')],
  ])('flags a %s', (_, line) => {
    expect(findSecrets('src/x.ts', `const a = 1;\n${line}\n`, [])).toHaveLength(1);
  });

  it('reports the line, never the value', () => {
    const [finding] = findSecrets('a.ts', join('x\n', 'AI', 'za', 'C'.repeat(33)), []);
    expect(finding).toEqual({ path: 'a.ts', line: 2, reason: 'looks like a Google API key' });
  });

  it('ignores ordinary code and empty placeholders', () => {
    expect(findSecrets('server/.env.example', 'CARTESIA_API_KEY=\nSARVAM_API_KEY=\n', [])).toEqual([]);
    expect(findSecrets('src/a.ts', 'export const x = "hello world";', [])).toEqual([]);
  });

  it('skips lock files and binary assets', () => {
    expect(findSecrets('package-lock.json', join('AI', 'za', 'D'.repeat(33)), [])).toEqual([]);
    expect(findSecrets('public/clips/te/greeting.mp3', join('sk-', 'ant-', 'e'.repeat(20)), [])).toEqual([]);
  });

  it('flags a denylisted name in any case', () => {
    expect(findSecrets('docs/a.md', 'Built for ACME Corp', ['acme corp'])).toHaveLength(1);
  });
});

describe('parseDenylist', () => {
  it('drops comments and blank lines and lower-cases the rest', () => {
    expect(parseDenylist('# names\n\nAcme\r\n  Foo Bar  \n')).toEqual(['acme', 'foo bar']);
  });
});
