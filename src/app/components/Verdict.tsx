/**
 * @name Verdict.tsx
 * @functionality One compact result card: the verdict badge (icon and word), the scheme name, one plain line why, the rule trace with "you said: …" and the documents, office and source each collapsed, and one muted SAMPLE line.
 * @layer app (UI)
 * @see D32, N4, N7, docs/decisions.md D109 (7)
 */
import type { JSX } from 'react';
import type { ResultCard, RuleLine } from '../../domain/outputs';
import type { Lang, SchemeOutcome } from '../../domain/types';
import { OUTCOME_KEYS } from '../../i18n/keys';
import { Bi } from './Bi';
import { CheckIcon, ChevronIcon, CrossIcon, QuestionIcon } from './Icons';
import { label } from './text';
import { cx, disclosureSummary, pillSample } from './ui';
import type { Tone } from './verdicts';
import { TONE } from './verdicts';

export const TONE_BAND: Readonly<Record<Tone, string>> = {
  yes: 'bg-qualifies-bg text-qualifies',
  maybe: 'bg-may-bg text-may',
  no: 'bg-not-bg text-not',
};
export const TONE_SOLID: Readonly<Record<Tone, string>> = { yes: 'bg-qualifies-solid', maybe: 'bg-may-solid', no: 'bg-not-solid' };
const TONE_EDGE: Readonly<Record<Tone, string>> = { yes: 'border-qualifies', maybe: 'border-may', no: 'border-not' };

export function OutcomeIcon({ outcome, size }: { outcome: SchemeOutcome; size: number }): JSX.Element {
  if (outcome === 'QUALIFIES') return <CheckIcon size={size} />;
  if (outcome === 'DOES_NOT_QUALIFY') return <CrossIcon size={size} />;
  return <QuestionIcon size={size} />;
}

/** Icon + word, never colour alone, so the verdict still reads in greyscale. */
function OutcomeBadge({ outcome, lang }: { outcome: SchemeOutcome; lang: Lang }): JSX.Element {
  const tone = TONE[outcome];
  return (
    <div className={cx('flex items-center gap-3 rounded-md px-3 py-2 text-xl font-extrabold [&_.gloss]:text-md [&_.gloss]:font-bold [&_.gloss]:text-inherit', TONE_BAND[tone])}>
      <span className={cx('inline-flex size-9 flex-none items-center justify-center rounded-full text-on-primary', TONE_SOLID[tone])} aria-hidden="true">
        <OutcomeIcon outcome={outcome} size={20} />
      </span>
      <Bi k={OUTCOME_KEYS[outcome]} lang={lang} />
    </div>
  );
}

const MARK: Readonly<Record<'pass' | 'fail' | 'unknown', string>> = {
  pass: 'bg-qualifies-bg text-qualifies',
  fail: 'bg-not-bg text-not',
  unknown: 'bg-may-bg text-may',
};

function Trace({ rules, tone, lang }: { rules: readonly RuleLine[]; tone: 'pass' | 'fail' | 'unknown'; lang: Lang }): JSX.Element[] {
  return rules.map((rule) => (
    <li key={rule.id} className="grid grid-cols-[22px_auto_minmax(0,1fr)] items-start gap-2 text-md">
      <span className={cx('mt-1 inline-flex size-[22px] items-center justify-center rounded-full', MARK[tone])} aria-hidden="true">
        {tone === 'pass' ? <CheckIcon size={14} /> : tone === 'fail' ? <CrossIcon size={14} /> : <QuestionIcon size={14} />}
      </span>
      <code className="rounded-[6px] bg-surface-2 px-2 font-bold">{rule.id}</code>
      <span className="flex flex-col">
        <span>{rule.description}</span>
        <span className="text-sm text-muted">{rule.value === null ? label('ui_not_answered', lang) : label('ui_you_said', lang, { value: rule.value })}</span>
      </span>
    </li>
  ));
}

function Folded({ title, children }: { title: JSX.Element; children: JSX.Element }): JSX.Element {
  return (
    <details className="group border-t border-line">
      <summary className={disclosureSummary}>
        <ChevronIcon size={18} />
        {title}
      </summary>
      <div className="pb-2">{children}</div>
    </details>
  );
}

/** The SAMPLE status and the source's check date as one quiet line; the placeholder strings are untouched (N7). */
function SampleLine({ card, lang }: { card: ResultCard; lang: Lang }): JSX.Element {
  const checked = card.lastChecked === null ? label('ui_not_verified', lang) : label('ui_last_checked', lang, { date: card.lastChecked });
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
      {card.dataStatus === 'SAMPLE' && <span className={pillSample}>{label('ui_sample_data', lang)}</span>}
      <span>{checked}</span>
    </p>
  );
}

export function Verdict({ card, lang, delay }: { card: ResultCard; lang: Lang; delay: string }): JSX.Element {
  const verified = card.sourceUrl.startsWith('https://');
  return (
    <article className={cx('flex animate-rise flex-col gap-2 rounded-md border border-l-4 border-line bg-surface p-4', TONE_EDGE[TONE[card.outcome]], delay)}>
      <OutcomeBadge outcome={card.outcome} lang={lang} />
      <h3 className="text-lg font-bold">{card.schemeName}</h3>
      <p className="text-md">{card.headline.text}</p>
      <SampleLine card={card} lang={lang} />
      <Folded title={<span>{label('ui_how_decided', lang)}</span>}>
        <ul className="flex flex-col gap-2">
          <Trace rules={card.failedRules} tone="fail" lang={lang} />
          <Trace rules={card.unknownRules} tone="unknown" lang={lang} />
          <Trace rules={card.matchedRules} tone="pass" lang={lang} />
        </ul>
      </Folded>
      <Folded title={<span>{card.outcome === 'DOES_NOT_QUALIFY' ? label('ui_source', lang) : `${label('ui_documents', lang)} · ${label('ui_office', lang)}`}</span>}>
        <dl className="m-0 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-1 text-md [&_dd]:m-0 [&_dt]:font-bold">
          {card.outcome !== 'DOES_NOT_QUALIFY' && (
            <>
              <dt>{label('ui_documents', lang)}</dt>
              <dd>{card.documents.join(', ')}</dd>
              <dt>{label('ui_office', lang)}</dt>
              <dd>{card.office}</dd>
            </>
          )}
          <dt>{label('ui_source', lang)}</dt>
          <dd className="[overflow-wrap:anywhere]">
            {verified ? (
              <a href={card.sourceUrl} target="_blank" rel="noreferrer">
                {card.sourceUrl}
              </a>
            ) : (
              <span className="text-muted">{card.sourceUrl}</span>
            )}
          </dd>
        </dl>
      </Folded>
    </article>
  );
}
