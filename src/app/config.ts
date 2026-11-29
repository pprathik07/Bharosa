/**
 * @name config.ts
 * @functionality Optional settings (default language), the /tests route check and the ?debug=1 flag.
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

export function debugRequested(search: string): boolean {
  return new URLSearchParams(search).get('debug') === '1';
}
