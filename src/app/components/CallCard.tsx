/**
 * @name CallCard.tsx
 * @functionality The talk card's head (the page's h1, AI disclosure, detected language, no-voice notice) and the start screen with trust chips before the call.
 * @layer app (UI)
 * @see D24, D32, D66 (2, 4), D109 (1, 4), D111
 */
import type { JSX } from 'react';
import type { PhraseKey } from '../../domain/outputs';
import type { Lang } from '../../domain/types';
import { LANGUAGE_NAMES } from '../../i18n/samples';
import { Bi } from './Bi';
import { CodeIcon, KeyboardIcon, LockIcon, PhoneIcon, ShieldIcon } from './Icons';
import { label } from './text';
import { buttonAccent, buttonXl, card, cardHead, cx, disclosureSummary, hint, noticeInfo, noticeWarn, pillQuiet, trustChip, zoneTitle } from './ui';

/** Who is talking, said up front (D24): an AI assistant, and the AI chip only when extraction is on. */
function AiLine({ lang, aiExtraction, fallbackUsed }: { lang: Lang; aiExtraction: boolean; fallbackUsed: boolean }): JSX.Element {
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
      <span className="rounded-[6px] border-[1.5px] border-ink px-2 py-1 text-sm font-extrabold text-ink">{label('ui_ai_tag', lang)}</span>
      <Bi k="ui_ai_disclosure" lang={lang} />
      {aiExtraction && <span className={pillQuiet}>{label('ui_ai_first_sentence', lang)}</span>}
      {fallbackUsed && <span className={pillQuiet}>{label('ui_fallback_used', lang)}</span>}
    </p>
  );
}

interface TalkHeadProps {
  lang: Lang;
  /** True once the call has started: the language it was detected in is shown. */
  started: boolean;
  /** False when this device has no voice for the call's language: replies are then text only. */
  voiceReady: boolean;
  aiExtraction: boolean;
  fallbackUsed: boolean;
}

/** The one h1 of the browser page, with the AI disclosure beside it (D24, D109 (4)). */
export function TalkHead({ lang, started, voiceReady, aiExtraction, fallbackUsed }: TalkHeadProps): JSX.Element {
  return (
    <>
      <div className={cardHead}>
        <h1 id="call-title" className={zoneTitle}>
          <Bi k="ui_talk_title" lang={lang} />
        </h1>
        {started && (
          <span className="text-md text-muted">
            {label('ui_detected_lang', lang)}: <strong className="text-ink">{LANGUAGE_NAMES[lang]}</strong>
          </span>
        )}
      </div>
      <AiLine lang={lang} aiExtraction={aiExtraction} fallbackUsed={fallbackUsed} />
      {!voiceReady && (
        <p className={noticeWarn} role="status">
          <Bi k="ui_no_voice" lang={lang} />
        </p>
      )}
    </>
  );
}

const TRUST: readonly { key: PhraseKey; Icon: typeof CodeIcon }[] = [
  { key: 'ui_trust_rules', Icon: CodeIcon },
  { key: 'ui_trust_value', Icon: ShieldIcon },
  { key: 'ui_trust_typing', Icon: KeyboardIcon },
  { key: 'ui_trust_private', Icon: LockIcon },
];

interface StartCardProps extends Omit<TalkHeadProps, 'started'> {
  micAvailable: boolean;
  onStart: () => void;
}

/** Before the call: one primary button, trust chips, and the privacy line on request. */
export function StartCard({ lang, micAvailable, onStart, ...head }: StartCardProps): JSX.Element {
  return (
    <section className={cx(card, 'flex flex-col gap-3')} aria-labelledby="call-title">
      <TalkHead lang={lang} started={false} {...head} />
      <div className="flex flex-col gap-5 py-3 max-md:gap-4">
        <p className="text-xl leading-normal font-bold max-md:text-lg">{label('ui_landing_title', lang)}</p>
        <button type="button" className={cx(buttonAccent, buttonXl)} onClick={onStart}>
          <PhoneIcon size={24} />
          <Bi k="ui_start_call" lang={lang} />
        </button>
        {!micAvailable && (
          <p className={noticeInfo}>
            <Bi k="ui_mic_unavailable" lang={lang} />
          </p>
        )}
        <ul className="flex flex-wrap gap-2">
          {TRUST.map(({ key, Icon }) => (
            <li key={key} className={trustChip}>
              <Icon size={18} />
              <span>{label(key, lang)}</span>
            </li>
          ))}
        </ul>
        <details className="group">
          <summary className={disclosureSummary}>
            <LockIcon size={18} />
            <Bi k="ui_privacy_title" lang={lang} />
          </summary>
          <p className={hint}>{label('ui_landing_privacy', lang)}</p>
        </details>
      </div>
    </section>
  );
}
