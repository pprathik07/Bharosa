/**
 * @name contrast.test.ts
 * @functionality Secondary text and status text keep at least 4.5:1 contrast on every surface, in the light and the dark theme.
 * @layer tests
 * @see docs/decisions.md D66 (9), src/app/styles/tokens.css
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '../../src/app/styles/tokens.css'), 'utf8');

function themeTokens(selector: string): Map<string, string> {
  const start = css.indexOf(selector);
  const block = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return new Map([...block.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1] ?? '', m[2] ?? '']));
}

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

const SURFACES = ['--bg', '--surface', '--surface-2'];
const PAIRS: readonly (readonly [string, readonly string[]])[] = [
  ['--muted-text', [...SURFACES, '--accent-soft']],
  ['--missing', SURFACES],
  ['--text', SURFACES],
  ['--heard', ['--heard-bg', '--surface']],
  ['--confirmed', ['--confirmed-bg', '--surface']],
  ['--primary', ['--primary-soft', '--surface']],
  ['--banner-text', ['--banner-bg']],
  // White marks on the filled verdict icons and the accent button's text (D109, D110).
  ['--on-primary', ['--qualifies-solid', '--may-qualify-solid', '--not-qualify-solid', '--primary-fill']],
  ['--on-accent', ['--accent']],
  // Verdict and notice words on their own tinted grounds.
  ['--may-qualify', ['--may-qualify-bg']],
  ['--not-qualify', ['--not-qualify-bg']],
  ['--info', ['--info-bg']],
];

describe.each([
  ['light', ":root[data-theme='light']"],
  ['dark', ":root[data-theme='dark']"],
])('%s theme (D66 (9))', (_name, selector) => {
  const tokens = themeTokens(selector);
  it.each(PAIRS.flatMap(([fg, bgs]) => bgs.map((bg) => [fg, bg] as const)))('%s on %s is at least 4.5:1', (fg, bg) => {
    const a = tokens.get(fg);
    const b = tokens.get(bg);
    expect(a, fg).toBeDefined();
    expect(b, bg).toBeDefined();
    expect(ratio(a ?? '', b ?? '')).toBeGreaterThanOrEqual(4.5);
  });

  // The "Qualifies" word on its band is large bold text (28 px), where WCAG asks 3:1; the palette is frozen (D109).
  it('--qualifies on --qualifies-bg is at least 3:1 (large text only)', () => {
    expect(ratio(tokens.get('--qualifies') ?? '', tokens.get('--qualifies-bg') ?? '')).toBeGreaterThanOrEqual(3);
  });
});
