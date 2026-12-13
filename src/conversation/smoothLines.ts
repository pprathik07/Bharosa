/**
 * @name smoothLines.ts
 * @functionality Output step on the reducer's effects (both channels): a value-free acknowledgement before the next question after a confirmed answer, and the read-back as one sentence per fact. The reducer and every rule are untouched.
 * @layer conversation (pure)
 * @see docs/decisions.md D6, D45, D94
 */
import type { PhraseFn, PhraseKey, SpokenLine } from '../domain/outputs';
import type { FactKey, Lang } from '../domain/types';
import { FACT_KEYS } from '../domain/types';
import { FACT_NAME_KEYS } from '../i18n/keys';
import type { Effect } from './effects';

/** Rotated by the confirmed fact, so the same word is not heard twice in a row (D94). */
export const ACK_KEYS = ['ack_thanks', 'ack_got_it', 'ack_okay'] as const satisfies readonly PhraseKey[];
/** Languages whose acknowledgements the owner has worded; te/hi hold copies until then (D14, D94). */
export const ACK_LANGS: readonly Lang[] = ['en'];

/** The ration card's value ("has a ration card") does not fit a sentence, so it keeps "Name: value". */
const READBACK_SENTENCE: Partial<Record<FactKey, PhraseKey>> = {
  age: 'readback_age',
  maritalStatus: 'readback_maritalStatus',
  children: 'readback_children',
  landAcres: 'readback_landAcres',
  monthlyIncome: 'readback_monthlyIncome',
  rationCard: 'readback_rationCard',
};

const confirmedIn = (effects: readonly Effect[]): FactKey | null => {
  for (const effect of effects) {
    if (effect.type === 'LOG' && effect.event.type === 'fact_status' && effect.event.status === 'confirmed') return effect.event.fact;
  }
  return null;
};

/** Only before a fresh question or the read-back: a revision already says its value, and a re-ask is not a thank-you. */
const takesAcknowledgement = (line: SpokenLine): boolean => line.key.startsWith('ask_') || line.key === 'readback_intro';

function readbackSentence(line: SpokenLine, phrase: PhraseFn, lang: Lang): SpokenLine {
  if (line.key !== 'readback_line' || line.params.value === phrase('value_not_given', lang).text) return line;
  const fact = FACT_KEYS.find((f) => phrase(FACT_NAME_KEYS[f], lang).text === line.params.factName);
  const key = fact === undefined ? undefined : READBACK_SENTENCE[fact];
  return key === undefined ? line : phrase(key, lang, line.params);
}

export function smoothEffects(effects: readonly Effect[], phrase: PhraseFn, lang: Lang): Effect[] {
  const confirmed = confirmedIn(effects);
  const firstSpeak = effects.find((e): e is Extract<Effect, { type: 'SPEAK' }> => e.type === 'SPEAK');
  const acknowledge = confirmed !== null && ACK_LANGS.includes(lang) && firstSpeak !== undefined && takesAcknowledgement(firstSpeak.line);
  const ack: Effect | null = acknowledge ? { type: 'SPEAK', line: phrase(ACK_KEYS[FACT_KEYS.indexOf(confirmed) % ACK_KEYS.length] ?? 'ack_thanks', lang) } : null;
  return effects.flatMap((effect): Effect[] => {
    if (effect.type !== 'SPEAK') return [effect];
    const line: Effect = { type: 'SPEAK', line: readbackSentence(effect.line, phrase, lang) };
    return ack !== null && effect === firstSpeak ? [ack, line] : [line];
  });
}
