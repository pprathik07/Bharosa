/**
 * @name language.ts
 * @functionality Which language to reply in: an explicit request switches at once; a silent switch needs the new script, 3+ words and two turns (or the first description); Latin never switches silently.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §4, docs/decisions.md D58
 */
import type { Lang } from '../domain/types';
import type { Lexicon } from '../extraction/lexicon';
import { containsPhrase, contentTokens, tokenize, withoutFillers } from '../extraction/lexicon';

const SCRIPTS: readonly { lang: Lang; pattern: RegExp }[] = [
  { lang: 'te', pattern: /\p{Script=Telugu}/gu },
  { lang: 'hi', pattern: /\p{Script=Devanagari}/gu },
  { lang: 'en', pattern: /[A-Za-z]/g },
];
const LANGS: readonly Lang[] = ['te', 'hi', 'en'];

/** A voice speaks one Indic script well; a line holding two is shown as text, never voiced (D58 (5)). */
export function mixesIndicScripts(text: string): boolean {
  return /\p{Script=Telugu}/u.test(text) && /\p{Script=Devanagari}/u.test(text);
}

/** A silent switch only on words that are clearly sentences, not one-word answers (D58). */
export const SILENT_SWITCH_MIN_WORDS = 3;
export const SILENT_SWITCH_TURNS = 2;
export const SILENT_SWITCH_MIN_CONFIDENCE = 0.8;

/** A new script seen in a turn that did not switch yet, kept so a second turn in a row can. */
export interface LangCandidate {
  lang: Lang;
  turns: number;
}

/** Majority script wins; digits-only text or a tie keeps the previous language. Used for the opt-out reply only. */
export function detectLanguage(text: string, previous: Lang): Lang {
  const counts = SCRIPTS.map(({ lang, pattern }) => ({ lang, count: (text.match(pattern) ?? []).length }));
  const best = Math.max(...counts.map((c) => c.count));
  if (best === 0) return previous;
  const leaders = counts.filter((c) => c.count === best);
  const [leader] = leaders;
  return leaders.length === 1 && leader !== undefined ? leader.lang : previous;
}

/** Telugu or Devanagari by majority, ignoring Latin: romanised Telugu and Hindi look like English (D58). */
export function indicScript(text: string): Lang | null {
  const te = (text.match(/\p{Script=Telugu}/gu) ?? []).length;
  const hi = (text.match(/\p{Script=Devanagari}/gu) ?? []).length;
  if (te === hi) return null;
  return te > hi ? 'te' : 'hi';
}

/** "In Telugu", "Hindi lo matladandi", "English please" switch; "I can speak Hindi" does not. */
export function explicitSwitch(text: string, lexicon: Lexicon): Lang | null {
  const tokens = withoutFillers(tokenize(text), lexicon);
  if (containsPhrase(tokens, lexicon.groups.abilityCues)) return null;
  const named = LANGS.filter((lang) => containsPhrase(tokens, lexicon.languageNames[lang]));
  const [lang] = named;
  if (named.length !== 1 || lang === undefined) return null;
  const short = contentTokens(tokens).length <= SILENT_SWITCH_MIN_WORDS;
  return short || containsPhrase(tokens, lexicon.groups.switchCues) ? lang : null;
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter((word) => /\p{L}/u.test(word)).length;
}

export interface SilentChoice {
  lang: Lang;
  candidate: LangCandidate | null;
}

/**
 * One utterance in another script never flips the call: a mis-heard fragment would. The first
 * description is the exception: it is her longest, clearest sentence, before any question.
 */
export function silentSwitch(
  text: string,
  current: Lang,
  candidate: LangCandidate | null,
  confidence: number | null,
  firstDescription: boolean,
): SilentChoice {
  const script = indicScript(text);
  if (script === null || script === current) return { lang: current, candidate: null };
  const sure = confidence === null || confidence >= SILENT_SWITCH_MIN_CONFIDENCE;
  if (!sure || wordCount(text) < SILENT_SWITCH_MIN_WORDS) return { lang: current, candidate: null };
  const turns = candidate?.lang === script ? candidate.turns + 1 : 1;
  if (firstDescription || turns >= SILENT_SWITCH_TURNS) return { lang: script, candidate: null };
  return { lang: current, candidate: { lang: script, turns } };
}
