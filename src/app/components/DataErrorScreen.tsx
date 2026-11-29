/**
 * @name DataErrorScreen.tsx
 * @functionality Blocking screen when a data file is invalid, naming the file and field.
 * @layer app (UI)
 * @see docs/system-design.md §8
 */
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import { label } from './text';

interface DataErrorScreenProps {
  problems: readonly string[];
  lang: Lang;
}

/** Blocking: the conversation never starts on invalid data. Problems name the file and field. */
export function DataErrorScreen({ problems, lang }: DataErrorScreenProps): JSX.Element {
  return (
    <main className="data-error" role="alert">
      <h1>{label('ui_data_error', lang)}</h1>
      <ul>
        {problems.map((problem) => (
          <li key={problem}>
            <code>{problem}</code>
          </li>
        ))}
      </ul>
    </main>
  );
}
