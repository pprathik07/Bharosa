/**
 * @name schemesCounter.test.ts
 * @functionality The "sessions that found a scheme" counter shows a real count in the browser flow and is left out on /call, which keeps no such count.
 * @layer test
 * @see src/app/components/SchemesColumn.tsx, src/app/call/CallPage.tsx
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ResultsPanel } from '../../src/app/components/SchemesColumn';
import { label } from '../../src/app/components/text';

const render = (sessionsWithScheme: number | null): string =>
  renderToStaticMarkup(createElement(ResultsPanel, { cards: [], sms: null, sessionsWithScheme, lang: 'en', onAskSms: null }));

const counterLabel = label('ui_sessions_found', 'en');

describe('ResultsPanel counter', () => {
  it('shows the count when there is one', () => {
    expect(render(2)).toContain(counterLabel);
    expect(render(2)).toMatch(/<strong[^>]*>2<\/strong>/);
  });

  it('is left out when the page keeps no count, so it never shows a false 0', () => {
    expect(render(null)).not.toContain(counterLabel);
  });
});
