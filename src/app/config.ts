/**
 * @name config.ts
 * @functionality Optional settings (default language), the /tests, /call and /browser route checks and the ?debug=1 flag.
 * @layer app (UI)
 * @see docs/system-design.md §5
 */
import type { Lang } from '../domain/types';
import { LANGS } from '../domain/types';

function isLang(value: string | undefined): value is Lang {
  return LANGS.some((lang) => lang === value);
}

// Every setting is optional: the app runs with no .env at all (AGENTS.md rule 2).
export const DEFAULT_LANG: Lang = isLang(import.meta.env.VITE_DEFAULT_LANG) ? import.meta.env.VITE_DEFAULT_LANG : 'te';

/** One extra page needs no router library: /tests shows the ten required cases. */
export function isTestRoute(pathname: string): boolean {
  return pathname.replace(/\/+$/, '') === '/tests';
}

/** The call page (D61); it works only on the dev server with keys, and says so otherwise. */
export function isCallRoute(pathname: string): boolean {
  return pathname.replace(/\/+$/, '') === '/call';
}

/** The browser flow's own address; `/` opens Call mode when the call is ready (D112). */
export const BROWSER_PATH = '/browser';

export function isBrowserRoute(pathname: string): boolean {
  return pathname.replace(/\/+$/, '') === BROWSER_PATH;
}

export function debugRequested(search: string): boolean {
  return new URLSearchParams(search).get('debug') === '1';
}

/** The prototype's scripted callers start collapsed; `?demo=1` opens them on load (D66 (3)). */
export function demoRequested(search: string): boolean {
  return new URLSearchParams(search).get('demo') === '1';
}
