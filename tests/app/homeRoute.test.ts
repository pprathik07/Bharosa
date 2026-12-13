/**
 * @name homeRoute.test.ts
 * @functionality The browser flow keeps its own address once `/` opens Call mode (D112).
 * @layer tests
 * @see src/app/config.ts, src/app/HomeRoute.tsx, docs/decisions.md D112
 */
import { describe, expect, it } from 'vitest';
import { BROWSER_PATH, isBrowserRoute, isCallRoute, isTestRoute } from '../../src/app/config';

describe('routes (D112)', () => {
  it('gives the browser flow its own address, so leaving a call never loops back to it', () => {
    expect(isBrowserRoute(BROWSER_PATH)).toBe(true);
    expect(isBrowserRoute('/browser/')).toBe(true);
    expect(isBrowserRoute('/')).toBe(false);
    expect(isCallRoute(BROWSER_PATH)).toBe(false);
    expect(isTestRoute(BROWSER_PATH)).toBe(false);
  });

  it('leaves `/` to the home route, which picks Call mode or the browser flow', () => {
    expect(isBrowserRoute('/')).toBe(false);
    expect(isCallRoute('/')).toBe(false);
    expect(isTestRoute('/')).toBe(false);
  });
});
