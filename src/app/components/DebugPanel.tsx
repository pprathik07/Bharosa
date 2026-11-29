/**
 * @name DebugPanel.tsx
 * @functionality ?debug=1 panel listing log events (which hold no personal data).
 * @layer app (UI)
 * @see D9
 */
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import type { LogEvent } from '../../ports/logger';
import { label } from './text';

interface DebugPanelProps {
  events: readonly LogEvent[];
  lang: Lang;
}

/** Shown with ?debug=1. Log events cannot hold personal data by type (D9), so they are safe to display. */
export function DebugPanel({ events, lang }: DebugPanelProps): JSX.Element {
  return (
    <section className="panel debug" aria-labelledby="debug-title">
      <h2 id="debug-title">{label('ui_debug', lang)}</h2>
      <ol>
        {events.map((event, index) => (
          <li key={index}>
            <code>{JSON.stringify(event)}</code>
          </li>
        ))}
      </ol>
    </section>
  );
}
