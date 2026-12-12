/**
 * @name schemesCounter.test.ts
 * @functionality The "sessions that found a scheme" counter shows a real count in the browser flow and is left out on /call, which keeps no such count.
 * @layer test
 * @see src/app/components/SchemesColumn.tsx, src/app/call/CallPage.tsx
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SchemesColumn } from '../../src/app/components/SchemesColumn';

const render = (sessionsWithScheme: number | null): string =>
  renderToStaticMarkup(createElement(SchemesColumn, { cards: [], sms: null, schemeNames: [], sessionsWithScheme, lang: 'en' }));

describe('SchemesColumn counter', () => {
  it('shows the count when there is one', () => {
    expect(render(2)).toContain('<strong>2</strong>');
    expect(render(2)).toContain('class="counter"');
  });

  it('is left out when the page keeps no count, so it never shows a false 0', () => {
    expect(render(null)).not.toContain('class="counter"');
  });
});
