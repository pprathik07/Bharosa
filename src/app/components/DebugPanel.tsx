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
import { card, zoneTitle } from './ui';

interface DebugPanelProps {
  events: readonly LogEvent[];
  lang: Lang;
}

/** Shown with ?debug=1. Log events cannot hold personal data by type (D9), so they are safe to display. */
export function DebugPanel({ events, lang }: DebugPanelProps): JSX.Element {
  return (
    <section className={card} aria-labelledby="debug-title">
      <h2 id="debug-title" className={zoneTitle}>
        {label('ui_debug', lang)}
      </h2>
      <ol className="mt-2 grid max-h-80 list-decimal gap-1 overflow-y-auto pl-6 text-sm">
        {events.map((event, index) => (
          <li key={index}>
            <code>{JSON.stringify(event)}</code>
          </li>
        ))}
      </ol>
    </section>
  );
}
