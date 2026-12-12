/**
 * @name Bi.tsx
 * @functionality Bilingual label: text in the caller's language with a smaller English gloss beside it, never stacked.
 * @layer app (UI)
 * @see D33, D66 (8)
 */
import type { JSX } from 'react';
import type { PhraseKey, PhraseParams } from '../../domain/outputs';
import type { Lang } from '../../domain/types';
import { gloss, label } from './text';

interface BiProps {
  k: PhraseKey;
  lang: Lang;
  params?: PhraseParams;
  className?: string;
}

/** A label in the caller's language with its English gloss, as in the design. */
export function Bi({ k, lang, params, className }: BiProps): JSX.Element {
  const english = gloss(k, lang, params);
  return (
    <span className={`bi${className === undefined ? '' : ` ${className}`}`}>
      <span className="bi-main" lang={lang}>
        {label(k, lang, params)}
      </span>
      {english !== null && (
        <span className="bi-gloss" lang="en">
          {english}
        </span>
      )}
    </span>
  );
}
