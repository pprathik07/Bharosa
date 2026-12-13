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
import { ChevronIcon } from './Icons';
import { cx, disclosureSummary, hint } from './ui';

const HOW: readonly PhraseKey[] = ['ui_how_1', 'ui_how_2', 'ui_how_3', 'ui_how_4'];
const PRIVACY: readonly PhraseKey[] = ['ui_privacy_1', 'ui_privacy_2', 'ui_privacy_3'];

function Panel({ title, lines, lang }: { title: PhraseKey; lines: readonly PhraseKey[]; lang: Lang }): JSX.Element {
  return (
    <details className="group">
      <summary className={cx(disclosureSummary, 'text-primary')}>
        <ChevronIcon size={18} />
        <Bi k={title} lang={lang} />
      </summary>
      <ul className="mt-2 list-disc pl-6 text-md text-muted">
        {lines.map((key) => (
          <li key={key}>{label(key, lang)}</li>
        ))}
      </ul>
    </details>
  );
}

export function FooterLinks({ lang }: { lang: Lang }): JSX.Element {
  return (
    <footer className="flex flex-col gap-3 border-t border-line pt-4">
      <p className="flex flex-wrap items-baseline gap-3">
        <a className="inline-flex min-h-11 items-center font-bold" href="/tests">
          <Bi k="ui_run_tests" lang={lang} />
        </a>
        <span className={hint}>{label('ui_stack', lang)}</span>
      </p>
      <Panel title="ui_how_title" lines={HOW} lang={lang} />
      <Panel title="ui_privacy_title" lines={PRIVACY} lang={lang} />
      <p className={hint}>{label('ui_footer', lang)}</p>
    </footer>
  );
}
