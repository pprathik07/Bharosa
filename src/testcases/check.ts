/**
 * @name check.ts
 * @functionality Case result types, deepEqual and the safe runner used by the /tests page.
 * @layer testcases
 * @see docs/testing.md §5, docs/decisions.md D64
 */
import { SessionKit } from './session';

export interface Check {
  label: string;
  expected: unknown;
  actual: unknown;
  passed: boolean;
}

export interface CaseOutcome {
  passed: boolean;
  checks: Check[];
}

export interface RequiredCase {
  id: string;
  /** Developer-facing summary for the /tests page; not part of the user conversation. */
  summary: string;
  /** Plays the case on the kit's channel; the kit keeps every state reached, for the web/call comparison (D64). */
  run: (kit: SessionKit) => CaseOutcome;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, i) => deepEqual(item, b[i]));
  if (isRecord(a) && isRecord(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => k in b && deepEqual(a[k], b[k]));
  }
  return false;
}

export function check(label: string, expected: unknown, actual: unknown): Check {
  return { label, expected, actual, passed: deepEqual(expected, actual) };
}

export function outcome(checks: Check[]): CaseOutcome {
  return { passed: checks.length > 0 && checks.every((c) => c.passed), checks };
}

/** Runs a case and turns a thrown error into a failed check instead of crashing the page. */
export function runSafely(testCase: RequiredCase, kit: SessionKit = new SessionKit()): CaseOutcome {
  try {
    return testCase.run(kit);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return outcome([{ label: 'case threw', expected: 'no error', actual: message, passed: false }]);
  }
}
