/**
 * @name theme.ts
 * @functionality Light or dark theme for every page, starting light, kept in memory only.
 * @layer app (UI)
 * @see D19, D33, D112
 */
import { useEffect, useState } from 'react';
import type { Theme } from './components/Header';

/** Every page opens light (D112); dark is one tap away in More. Nothing is persisted (D19). */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>('light');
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
