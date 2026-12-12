/**
 * @name SchemesColumn.tsx
 * @functionality Your schemes: verdict badges, rule trace with what she said, source, SMS preview.
 * @layer app (UI)
 * @see D32
 */
import type { JSX } from 'react';
import type { ResultCard, RuleLine, SmsPreview } from '../../domain/outputs';
import type { Lang, SchemeOutcome } from '../../domain/types';
import { OUTCOME_KEYS } from '../../i18n/keys';
import { Bi } from './Bi';
import { CheckIcon, CrossIcon, DocIcon, MessageIcon, QuestionIcon, ScaleIcon } from './Icons';
import { label } from './text';

const TONE: Readonly<Record<SchemeOutcome, 'yes' | 'maybe' | 'no'>> = { QUALIFIES: 'yes', MAY_QUALIFY: 'maybe', DOES_NOT_QUALIFY: 'no' };
const OUTCOMES: readonly SchemeOutcome[] = ['QUALIFIES', 'MAY_QUALIFY', 'DOES_NOT_QUALIFY'];

function OutcomeIcon({ outcome, size }: { outcome: SchemeOutcome; size: number }): JSX.Element {
  if (outcome === 'QUALIFIES') return <CheckIcon size={size} />;
  if (outcome === 'DOES_NOT_QUALIFY') return <CrossIcon size={size} />;
  return <QuestionIcon size={size} />;
}

/** Icon + word, never colour alone, so the verdict still reads in greyscale. */
function OutcomeBadge({ outcome, lang }: { outcome: SchemeOutcome; lang: Lang }): JSX.Element {
  return (
    <div className={`badge badge-${TONE[outcome]}`}>
      <span className="badge-icon" aria-hidden="true">
        <OutcomeIcon outcome={outcome} size={20} />
      </span>
      <Bi k={OUTCOME_KEYS[outcome]} lang={lang} />
    </div>
  );
}

function Trace({ rules, tone, lang }: { rules: readonly RuleLine[]; tone: 'pass' | 'fail' | 'unknown'; lang: Lang }): JSX.Element[] {
  return rules.map((rule) => (
    <li key={rule.id} className={`trace trace-${tone}`}>
      <span className="trace-mark" aria-hidden="true">
        {tone === 'pass' ? <CheckIcon size={14} /> : tone === 'fail' ? <CrossIcon size={14} /> : <QuestionIcon size={14} />}
      </span>
      <code className="rule-id">{rule.id}</code>
      <span className="trace-text">
        <span>{rule.description}</span>
        <span className="trace-value">{rule.value === null ? label('ui_not_answered', lang) : label('ui_you_said', lang, { value: rule.value })}</span>
      </span>
    </li>
  ));
}

function Verdict({ card, lang }: { card: ResultCard; lang: Lang }): JSX.Element {
  const verified = card.sourceUrl.startsWith('https://');
  return (
    <article className={`verdict verdict-${TONE[card.outcome]}`}>
      <OutcomeBadge outcome={card.outcome} lang={lang} />
      <div className="verdict-title">
        <h3>{card.schemeName}</h3>
        {card.dataStatus === 'SAMPLE' && <span className="pill pill-sample label-caps">{label('ui_sample_data', lang)}</span>}
      </div>
      <p className="verdict-headline">{card.headline.text}</p>
      <details className="how" open>
        <summary>{label('ui_how_decided', lang)}</summary>
        <ul className="traces">
          <Trace rules={card.failedRules} tone="fail" lang={lang} />
          <Trace rules={card.unknownRules} tone="unknown" lang={lang} />
          <Trace rules={card.matchedRules} tone="pass" lang={lang} />
        </ul>
      </details>
      {card.outcome !== 'DOES_NOT_QUALIFY' && (
        <dl className="verdict-facts">
          <dt>{label('ui_documents', lang)}</dt>
          <dd>{card.documents.join(', ')}</dd>
          <dt>{label('ui_office', lang)}</dt>
          <dd>{card.office}</dd>
        </dl>
      )}
      <p className="source">
        {label('ui_source', lang)}:{' '}
        {verified ? (
          <a href={card.sourceUrl} target="_blank" rel="noreferrer">
            {card.sourceUrl}
          </a>
        ) : (
          <code>{card.sourceUrl}</code>
        )}{' '}
        · {card.lastChecked === null ? label('ui_not_verified', lang) : label('ui_last_checked', lang, { date: card.lastChecked })}
      </p>
    </article>
  );
}

function Sms({ preview, lang }: { preview: SmsPreview; lang: Lang }): JSX.Element {
  return (
    <div className="sms-block">
      <div className="sms-head">
        <MessageIcon size={18} />
        <Bi k="ui_sms" lang={lang} />
        <span className="pill pill-quiet">{label('ui_sms_not_sent', lang)}</span>
      </div>
      <div className="phone">
        <pre className="sms" lang={preview.lang}>
          {preview.text}
        </pre>
      </div>
      <p className="hint">{label('ui_sms_meta', lang, { chars: preview.charCount, encoding: preview.encoding, segments: preview.segments })}</p>
    </div>
  );
}

interface SchemesColumnProps {
  cards: readonly ResultCard[];
  sms: SmsPreview | null;
  schemeNames: readonly string[];
  /** Null where the page keeps no count (/call): the counter is left out rather than showing a false 0. */
  sessionsWithScheme: number | null;
  lang: Lang;
}

export function SchemesColumn({ cards, sms, schemeNames, sessionsWithScheme, lang }: SchemesColumnProps): JSX.Element {
  return (
    <section className="card" aria-labelledby="schemes-title">
      <div className="card-head">
        <h2 id="schemes-title" className="zone-title">
          <Bi k="ui_schemes_title" lang={lang} />
        </h2>
        {cards.length > 0 && (
          <div className="tally">
            {OUTCOMES.map((outcome) => {
              const count = cards.filter((c) => c.outcome === outcome).length;
              return count === 0 ? null : (
                <span key={outcome} className={`tally-item tone-${TONE[outcome]}`}>
                  <strong>{count}</strong> {label(OUTCOME_KEYS[outcome], lang)}
                </span>
              );
            })}
          </div>
        )}
      </div>
      <p className="rules-note">
        <ScaleIcon size={18} />
        <span>{label('ui_rules_note', lang)}</span>
      </p>
      {cards.length === 0 ? (
        <div className="empty">
          <DocIcon size={30} />
          <Bi k="ui_results_empty" lang={lang} />
          <ul className="empty-schemes">
            {schemeNames.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="verdicts">
          {cards.map((card) => (
            <Verdict key={card.schemeId} card={card} lang={lang} />
          ))}
        </div>
      )}
      {sms !== null && <Sms preview={sms} lang={lang} />}
      {sessionsWithScheme !== null && (
        <p className="counter">
          <Bi k="ui_sessions_found" lang={lang} />
          <strong>{sessionsWithScheme}</strong>
        </p>
      )}
    </section>
  );
}
