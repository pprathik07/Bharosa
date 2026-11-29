/**
 * @name numbers.ts
 * @functionality Number reader: digits and te/hi/en number words with multipliers (vela, hazaar, lakh).
 * @layer extraction (pure)
 * @see docs/testing.md §4
 */
import type { NumberWords, Token } from './lexicon';
import { tokenize } from './lexicon';

export interface NumberSpan {
  value: number;
  start: number;
  end: number;
}

type NumberPart = { kind: 'unit'; value: number; spoken: boolean } | { kind: 'multiplier'; value: number };

function partOf(token: Token | undefined, words: NumberWords): NumberPart | null {
  if (token === undefined || token.kind === 'break') return null;
  if (token.kind === 'number') return { kind: 'unit', value: token.value, spoken: false };
  const unit = words.units.get(token.text);
  if (unit !== undefined) return { kind: 'unit', value: unit, spoken: true };
  const multiplier = words.multipliers.get(token.text);
  if (multiplier !== undefined) return { kind: 'multiplier', value: multiplier };
  return null;
}

interface Group {
  total: number;
  current: number | null;
  lastMultiplier: number;
  lastUnitWasTens: boolean;
  start: number;
}

function groupValue(group: Group): number {
  return group.total + (group.current ?? 0);
}

function isTens(value: number): boolean {
  return value >= 20 && value < 100 && value % 10 === 0;
}

// Decides whether a unit continues the current number ("twenty five", "8 thousand 500")
// or starts a new one ("10 7", "20 5", "two children 10").
function unitContinues(group: Group, unit: number): boolean {
  if (group.current === null) return unit < group.lastMultiplier;
  return group.lastUnitWasTens && unit < 10;
}

function newGroup(start: number, current: number | null, lastUnitWasTens: boolean): Group {
  return { total: 0, current, lastMultiplier: Infinity, lastUnitWasTens, start };
}

/** A word that doubles as an ordinary word ("do" in "do not") is not a number in that position. */
function isBlocked(tokens: readonly Token[], index: number, words: NumberWords): boolean {
  const token = tokens[index];
  const next = tokens[index + 1];
  return token?.kind === 'word' && next?.kind === 'word' && words.notBefore.get(token.text)?.has(next.text) === true;
}

function addUnit(group: Group, unit: number, spoken: boolean): void {
  group.current = (group.current ?? 0) + unit;
  group.lastUnitWasTens = spoken && isTens(unit);
}

function addMultiplier(group: Group, multiplier: number): void {
  if (multiplier === 100) {
    group.current = (group.current ?? 1) * 100;
  } else {
    group.total += (group.current ?? 1) * multiplier;
    group.current = null;
    group.lastMultiplier = multiplier;
  }
  group.lastUnitWasTens = false;
}

/** Finds every number in the token stream, combining digits, number words and multipliers. */
export function findNumbers(tokens: readonly Token[], words: NumberWords): NumberSpan[] {
  const spans: NumberSpan[] = [];
  let group: Group | null = null;
  const close = (end: number): void => {
    if (group !== null) spans.push({ value: groupValue(group), start: group.start, end });
    group = null;
  };

  tokens.forEach((token, index) => {
    const part = isBlocked(tokens, index, words) ? null : partOf(token, words);
    if (part === null) {
      close(index);
    } else if (part.kind === 'unit') {
      if (group !== null && !unitContinues(group, part.value)) close(index);
      if (group === null) group = newGroup(index, part.value, part.spoken && isTens(part.value));
      else addUnit(group, part.value, part.spoken);
    } else {
      if (group !== null && part.value > 100 && part.value >= group.lastMultiplier) close(index);
      group ??= newGroup(index, null, false);
      addMultiplier(group, part.value);
    }
  });
  close(tokens.length);
  return spans;
}

export function parseNumbers(text: string, words: NumberWords): number[] {
  return findNumbers(tokenize(text), words).map((span) => span.value);
}
