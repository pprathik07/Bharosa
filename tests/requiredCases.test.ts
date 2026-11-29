/**
 * @name requiredCases.test.ts
 * @functionality Runs the ten required cases (the same ones as /tests).
 * @layer tests
 * @see docs/testing.md §3
 */
import { describe, expect, it } from 'vitest';
import { REQUIRED_CASES } from '../src/testcases/cases';
import { runSafely } from '../src/testcases/check';

describe('required cases (shared with the /tests page)', () => {
  it.each(REQUIRED_CASES.map((c) => [c.id, c] as const))('%s', (_, testCase) => {
    const result = runSafely(testCase);
    expect(result.checks.filter((c) => !c.passed)).toEqual([]);
    expect(result.passed).toBe(true);
  });
});
