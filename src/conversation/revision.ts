/**
 * @name revision.ts
 * @functionality Finds "<fact name> <value>" in an answer: "actually, change my age to 40" mid-call, or "age 40" at the read-back.
 * @layer conversation (pure)
 * @see D34, D45
 */
import type { FactKey } from '../domain/types';
import type { Lexicon, RevisableFact, Token } from '../extraction/lexicon';
import { containsPhrase, findPhrases, tokenize, withoutFillers } from '../extraction/lexicon';
import type { ParsedValue, ParseResult } from './confirmAnswer';
import { parseValueTokens } from './confirmAnswer';

const REVISABLE: readonly RevisableFact[] = ['age', 'maritalStatus', 'children', 'landAcres', 'monthlyIncome', 'rationCard'];

export interface NamedAnswer {
  fact: RevisableFact;
  result: ParseResult;
}

/**
 * The name of exactly one fact and whatever she said after it, read with that fact's own parser.
 * Two facts named, or none, is not a named answer: a guess about which one she meant would be wrong
 * half the time.
 */
export function namedAnswer(tokens: readonly Token[], exclude: FactKey | null, askable: readonly FactKey[], lexicon: Lexicon): NamedAnswer | null {
  const named = REVISABLE.filter((fact) => fact !== exclude && askable.includes(fact)).flatMap((fact) =>
    findPhrases(tokens, lexicon.factNames[fact]).map((span) => ({ fact, span })),
  );
  const facts = new Set(named.map((n) => n.fact));
  const only = named[0];
  if (facts.size !== 1 || only === undefined) return null;
  return { fact: only.fact, result: parseValueTokens(only.fact, tokens.slice(only.span.end), lexicon) };
}

/**
 * Recognises "actually, change my age to 40" said while another question is open.
 * It needs all three: a revision cue, the name of exactly one other fact, and a value for that fact
 * said after its name. Anything less is treated as an ordinary answer, so a normal reply is never
 * mistaken for a change. The new value is still a value she stated (AGENTS.md rule 4).
 */
export function detectRevision(text: string, currentFact: FactKey | null, askable: readonly FactKey[], lexicon: Lexicon): ParsedValue | null {
  const tokens = withoutFillers(tokenize(text), lexicon);
  if (!containsPhrase(tokens, lexicon.groups.revise)) return null;
  const named = namedAnswer(tokens, currentFact, askable, lexicon);
  return named !== null && named.result.kind === 'value' ? named.result : null;
}
