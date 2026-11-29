/**
 * @name FooterLinks.tsx
 * @functionality Footer: /tests link, how decisions are made, privacy and consent.
 * @layer app (UI)
 * @see D33
 */
import type { JSX } from 'react';
import type { PhraseKey } from '../../domain/outputs';
import type { Lang } from '../../domain/types';
import { Bi } from './Bi';
import { label } from './text';

const HOW: readonly PhraseKey[] = ['ui_how_1', 'ui_how_2', 'ui_how_3', 'ui_how_4'];
const PRIVACY: readonly PhraseKey[] = ['ui_privacy_1', 'ui_privacy_2', 'ui_privacy_3'];

function Panel({ title, lines, lang }: { title: PhraseKey; lines: readonly PhraseKey[]; lang: Lang }): JSX.Element {
  return (
    <details className="footer-panel">
      <summary>
        <Bi k={title} lang={lang} />
      </summary>
      <ul>
        {lines.map((key) => (
          <li key={key}>{label(key, lang)}</li>
        ))}
      </ul>
    </details>
  );
}

export function FooterLinks({ lang }: { lang: Lang }): JSX.Element {
  return (
    <footer className="footer">
      <p className="footer-row">
        <a href="/tests">
          <Bi k="ui_run_tests" lang={lang} />
        </a>
        <span className="hint">{label('ui_stack', lang)}</span>
      </p>
      <Panel title="ui_how_title" lines={HOW} lang={lang} />
      <Panel title="ui_privacy_title" lines={PRIVACY} lang={lang} />
      <p className="hint">{label('ui_footer', lang)}</p>
    </footer>
  );
}
