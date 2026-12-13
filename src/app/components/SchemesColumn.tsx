/**
 * @name SchemesColumn.tsx
 * @functionality Your schemes: before results, the schemes that will be checked; with results, a full-width panel with the verdict strip, compact cards in Qualifies / May qualify / Does not qualify order, the SMS preview, and a sticky bar (text summary, start over).
 * @layer app (UI)
 * @see D32, N4, N7, docs/decisions.md D109 (7)
 */
import type { JSX } from 'react';
import { spokenResults } from '../../conversation/outputs';
import { phrase } from '../../conversation/phrases';
import type { ResultCard, SmsPreview } from '../../domain/outputs';
import type { Lang } from '../../domain/types';
import { OUTCOME_KEYS } from '../../i18n/keys';
import { Bi } from './Bi';
import { DocIcon, MessageIcon, RestartIcon, ScaleIcon } from './Icons';
import { label } from './text';
import { buttonOutline, buttonPrimary, card, cardHead, cx, hint, pillQuiet, pillSample, zoneTitle } from './ui';
import { OutcomeIcon, TONE_BAND, TONE_SOLID, Verdict } from './Verdict';
import { OUTCOMES, TONE, orderedCards, verdictCounts } from './verdicts';

const SMS_ID = 'sms-preview';
// Cards arrive one after another; with reduced motion they simply appear (tokens.css).
const ENTER_DELAYS = ['[animation-delay:0ms]', '[animation-delay:60ms]', '[animation-delay:120ms]', '[animation-delay:180ms]', '[animation-delay:240ms]', '[animation-delay:300ms]'] as const;

function RulesNote({ lang }: { lang: Lang }): JSX.Element {
  return (
    <p className="flex items-start gap-2 rounded-md bg-surface-2 px-3 py-2 text-sm text-muted [&_svg]:mt-0.5 [&_svg]:flex-none">
      <ScaleIcon size={18} />
      <span>{label('ui_rules_note', lang)}</span>
    </p>
  );
}

/** Before any result: the schemes that will be checked, so the column is never an empty box. */
export function SchemesPreview({ schemeNames, lang }: { schemeNames: readonly string[]; lang: Lang }): JSX.Element {
  return (
    <section className={cx(card, 'flex flex-col gap-3')} aria-labelledby="schemes-title">
      <h2 id="schemes-title" className={zoneTitle}>
        <Bi k="ui_schemes_title" lang={lang} />
      </h2>
      <RulesNote lang={lang} />
      <p className="flex items-center gap-2 text-muted">
        <DocIcon size={22} />
        <Bi k="ui_results_empty" lang={lang} className="font-bold text-ink" />
      </p>
      {/* The schemes to be checked, each marked SAMPLE; no outcome or amount before the rules run. */}
      <ul className="flex flex-col gap-2">
        {schemeNames.map((name) => (
          <li key={name} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-line-strong px-3 py-2 text-md">
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-semibold">{name}</span>
              <span className="text-sm text-muted">{label('ui_not_checked', lang)}</span>
            </span>
            <span className={pillSample}>{label('ui_sample_data', lang)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The three counts, each with its icon and word, so the outcome reads before any card (D109 (7)). */
function VerdictStrip({ cards, lang }: { cards: readonly ResultCard[]; lang: Lang }): JSX.Element {
  const counts = verdictCounts(cards);
  return (
    <ul className="grid grid-cols-3 gap-2 max-md:grid-cols-1">
      {OUTCOMES.map((outcome) => {
        const tone = TONE[outcome];
        return (
          <li key={outcome} className={cx('flex items-center gap-3 rounded-md px-4 py-3 [&_.gloss]:text-inherit', TONE_BAND[tone])}>
            <span className={cx('inline-flex size-9 flex-none items-center justify-center rounded-full text-on-primary', TONE_SOLID[tone])} aria-hidden="true">
              <OutcomeIcon outcome={outcome} size={20} />
            </span>
            <strong className="text-2xl font-extrabold tabular-nums">{counts[outcome]}</strong>
            <Bi k={OUTCOME_KEYS[outcome]} lang={lang} className="font-bold" />
          </li>
        );
      })}
    </ul>
  );
}

function Sms({ preview, lang }: { preview: SmsPreview; lang: Lang }): JSX.Element {
  return (
    <div id={SMS_ID} className="flex scroll-mt-20 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 font-bold">
        <MessageIcon size={18} />
        <Bi k="ui_sms" lang={lang} />
        <span className={pillQuiet}>{label('ui_sms_not_sent', lang)}</span>
      </div>
      <div className="max-w-[340px] rounded-[24px] border-8 border-surface-2 bg-bg p-3">
        <pre className="m-0 rounded-[16px_16px_16px_4px] border border-line bg-surface p-3 font-[inherit] text-md whitespace-pre-wrap" lang={preview.lang}>
          {preview.text}
        </pre>
      </div>
      <p className={hint}>{label('ui_sms_meta', lang, { chars: preview.charCount, encoding: preview.encoding, segments: preview.segments })}</p>
    </div>
  );
}

interface ResultsPanelProps {
  cards: readonly ResultCard[];
  sms: SmsPreview | null;
  /** Null where the page keeps no count (/call): the counter is left out rather than showing a false 0. */
  sessionsWithScheme: number | null;
  lang: Lang;
  /** Present while the SMS question is open: asks for the summary the same way her typed "yes" would. */
  onAskSms: (() => void) | null;
  /** Absent on /call, where the call itself is ended from the stage. */
  onStartOver?: () => void;
}

export function ResultsPanel({ cards, sms, sessionsWithScheme, lang, onAskSms, onStartOver }: ResultsPanelProps): JSX.Element {
  const showSms = (): void => {
    if (sms === null) onAskSms?.();
    else document.getElementById(SMS_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return (
    <section className={cx(card, 'flex flex-col gap-4')} aria-labelledby="schemes-title">
      <div className={cardHead}>
        <h2 id="schemes-title" className={zoneTitle}>
          <Bi k="ui_schemes_title" lang={lang} />
        </h2>
        {sessionsWithScheme !== null && (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Bi k="ui_sessions_found" lang={lang} />
            <strong className="text-lg text-ink">{sessionsWithScheme}</strong>
          </p>
        )}
      </div>
      {/* The same "N of 5 schemes" line Bharosa says at the end, so screen and voice agree. */}
      {cards.length > 0 && <p className="text-md font-semibold">{spokenResults(cards, lang, phrase)[0]?.text}</p>}
      <VerdictStrip cards={cards} lang={lang} />
      <RulesNote lang={lang} />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] items-start gap-3">
        {orderedCards(cards).map((c, i) => (
          <Verdict key={c.schemeId} card={c} lang={lang} delay={ENTER_DELAYS[Math.min(i, ENTER_DELAYS.length - 1)] ?? ''} />
        ))}
      </div>
      {sms !== null && <Sms preview={sms} lang={lang} />}
      {(sms !== null || onAskSms !== null || onStartOver !== undefined) && (
        <div className="sticky bottom-0 z-[3] -mx-6 -mb-4 flex flex-wrap gap-3 rounded-b-lg border-t border-line bg-surface px-6 py-3 shadow-dock max-md:-mx-4 max-md:px-4">
          {(sms !== null || onAskSms !== null) && (
            <button type="button" className={cx(buttonPrimary, 'min-h-12')} onClick={showSms}>
              <MessageIcon size={20} />
              <Bi k="ui_sms" lang={lang} />
            </button>
          )}
          {onStartOver !== undefined && (
            <button type="button" className={buttonOutline} onClick={onStartOver}>
              <RestartIcon size={20} />
              <Bi k="ui_start_over" lang={lang} />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
