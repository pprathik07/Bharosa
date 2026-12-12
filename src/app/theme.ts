/**
 * @name theme.ts
 * @functionality Light or dark theme for every page, kept in memory only.
 * @layer app (UI)
 * @see D19, D33
 */
import { useEffect, useState } from 'react';
import type { Theme } from './components/Header';

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Theme lives in memory only: nothing is persisted (D19). */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(systemTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return [
    theme,
    () => {
      setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
    },
  ];
}
