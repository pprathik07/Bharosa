/**
 * @name revision.ts
 * @functionality Detects "actually, change my age to 40" said while another question is open.
 * @layer conversation (pure)
 * @see D34
 */
import type { FactKey } from '../domain/types';
import type { Lexicon, RevisableFact } from '../extraction/lexicon';
import { containsPhrase, findPhrases, tokenize, withoutFillers } from '../extraction/lexicon';
import type { ParsedValue } from './confirmAnswer';
import { parseValueTokens } from './confirmAnswer';

const REVISABLE: readonly RevisableFact[] = ['age', 'maritalStatus', 'children', 'landAcres', 'monthlyIncome', 'rationCard'];

/**
 * Recognises "actually, change my age to 40" said while another question is open.
 * It needs all three: a revision cue, the name of exactly one other fact, and a value for that fact
 * said after its name. Anything less is treated as an ordinary answer, so a normal reply is never
 * mistaken for a change. The new value is still a value she stated (AGENTS.md rule 4).
 */
export function detectRevision(text: string, currentFact: FactKey | null, askable: readonly FactKey[], lexicon: Lexicon): ParsedValue | null {
  const tokens = withoutFillers(tokenize(text), lexicon);
  if (!containsPhrase(tokens, lexicon.groups.revise)) return null;

  const named = REVISABLE.filter((fact) => fact !== currentFact && askable.includes(fact)).flatMap((fact) =>
    findPhrases(tokens, lexicon.factNames[fact]).map((span) => ({ fact, span })),
  );
  const facts = new Set(named.map((n) => n.fact));
  const only = named[0];
  if (facts.size !== 1 || only === undefined) return null;

  const result = parseValueTokens(only.fact, tokens.slice(only.span.end), lexicon);
  return result.kind === 'value' ? result : null;
}
