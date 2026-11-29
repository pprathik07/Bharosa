/**
 * @name sms.ts
 * @functionality Builds the SMS preview: GSM-7/Unicode segments, 3-segment limit; never sends.
 * @layer conversation (pure)
 * @see docs/data-model.md §4, D11
 */
import type { PhraseFn, ResultCard, SmsPreview } from '../domain/outputs';
import type { Lang } from '../domain/types';
import { HELPLINE_PLACEHOLDER } from '../domain/types';
import { OUTCOME_KEYS } from '../i18n/keys';

const GSM_BASIC = new Set([
  ...Array.from('@£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà'),
  '\n',
  '\r',
]);
const GSM_EXTENDED = new Set(Array.from('^{}\\[~]|€'));
const MAX_SEGMENTS = 3;

interface Layout {
  documents: boolean;
  ruleIds: boolean;
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function ruleIdsFor(card: ResultCard): string[] {
  return (card.outcome === 'DOES_NOT_QUALIFY' ? card.failedRules : card.matchedRules).map((r) => r.id);
}

function composeLines(cards: readonly ResultCard[], lang: Lang, phrase: PhraseFn, layout: Layout): string[] {
  const lines = [phrase('sms_greeting', lang).text];
  for (const card of cards) {
    const outcome = phrase(OUTCOME_KEYS[card.outcome], lang).text;
    const ids = ruleIdsFor(card);
    lines.push(
      layout.ruleIds && ids.length > 0
        ? phrase('sms_scheme_line', lang, { schemeName: card.schemeName, outcome, ruleIds: ids.join(', ') }).text
        : phrase('sms_scheme_line_plain', lang, { schemeName: card.schemeName, outcome }).text,
    );
  }
  const hopeful = cards.filter((c) => c.outcome !== 'DOES_NOT_QUALIFY');
  const documents = unique(hopeful.flatMap((c) => c.documents));
  if (layout.documents && documents.length > 0) lines.push(phrase('sms_documents', lang, { documents: documents.join(', ') }).text);
  if (hopeful.length > 0) lines.push(phrase('sms_office', lang, { office: unique(hopeful.map((c) => c.office)).join(', ') }).text);
  lines.push(phrase('sms_source', lang, { source: unique(cards.map((c) => c.sourceUrl)).join(', ') }).text);
  lines.push(phrase('sms_helpline', lang, { helpline: HELPLINE_PLACEHOLDER }).text);
  if (cards.some((c) => c.dataStatus === 'SAMPLE')) lines.push(phrase('sms_sample', lang).text);
  return lines;
}

export function smsEncoding(text: string): SmsPreview['encoding'] {
  return Array.from(text).every((ch) => GSM_BASIC.has(ch) || GSM_EXTENDED.has(ch)) ? 'GSM-7' : 'UNICODE';
}

export function smsSegments(text: string): number {
  if (smsEncoding(text) === 'GSM-7') {
    const septets = Array.from(text).reduce((sum, ch) => sum + (GSM_EXTENDED.has(ch) ? 2 : 1), 0);
    return septets <= 160 ? 1 : Math.ceil(septets / 153);
  }
  // UCS-2 counts UTF-16 code units.
  return text.length <= 70 ? 1 : Math.ceil(text.length / 67);
}

function preview(text: string, lang: Lang): SmsPreview {
  return { lang, text, charCount: Array.from(text).length, encoding: smsEncoding(text), segments: smsSegments(text), sent: false };
}

/** Deterministic; never sends (D11). Drops documents, then rule IDs, to stay within 3 segments. */
export function buildSmsPreview(cards: readonly ResultCard[], lang: Lang, phrase: PhraseFn): { preview: SmsPreview; truncated: boolean } {
  const layouts: Layout[] = [
    { documents: true, ruleIds: true },
    { documents: false, ruleIds: true },
    { documents: false, ruleIds: false },
  ];
  let last: SmsPreview | null = null;
  for (const [index, layout] of layouts.entries()) {
    last = preview(composeLines(cards, lang, phrase, layout).join('\n'), lang);
    if (last.segments <= MAX_SEGMENTS) return { preview: last, truncated: index > 0 };
  }
  if (last === null) throw new Error('No SMS layout was tried');
  return { preview: last, truncated: true };
}
