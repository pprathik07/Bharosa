/**
 * @name results.ts
 * @functionality After the results: CLARIFY (documents, why, repeat), a revision that re-checks, then the SMS offer yes/no.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §6 (RESULTS / SMS_OFFER), docs/decisions.md D56
 */
import type { ResultCard } from '../../domain/outputs';
import { containsPhrase, tokenize } from '../../extraction/lexicon';
import { callVerdict, resultCards } from '../outputs';
import { buildSmsPreview } from '../sms';
import type { MachineContext, Transition, Turn } from '../turn';
import { applyRevision } from './confirm';
import { evaluate, speakResults } from './evaluate';

function currentCards(turn: Turn, ctx: MachineContext): ResultCard[] {
  return resultCards(turn.state.results ?? [], ctx.schemes, turn.state.facts, turn.state.lang, ctx.phrase);
}

/** Documents and office for each scheme she meets or may meet; a SAMPLE scheme says they are not in the data yet (D60). */
function clarifyDocuments(turn: Turn, ctx: MachineContext): Turn {
  const open = currentCards(turn, ctx).filter((card) => card.outcome !== 'DOES_NOT_QUALIFY');
  if (open.length === 0) return turn.speak('clarify_none');
  for (const card of open) {
    if (card.dataStatus === 'SAMPLE') turn.speak('clarify_docs_sample', { schemeName: card.schemeName });
    else turn.speak('clarify_docs', { schemeName: card.schemeName, documents: card.documents.join(', '), office: card.office });
  }
  return turn;
}

/** "Why?": the verdict line of each scheme that is not Qualifies names the failed rule or the missing fact. */
function clarifyWhy(turn: Turn, ctx: MachineContext): Turn {
  const cards = currentCards(turn, ctx);
  const notMet = cards.filter((card) => card.outcome !== 'QUALIFIES');
  for (const card of notMet.length > 0 ? notMet : cards) {
    turn.emit({ type: 'SPEAK', line: ctx.channel === 'call' ? callVerdict(card, turn.state.lang, ctx.phrase) : card.headline });
  }
  return turn;
}

export function smsReply(turn: Turn, ctx: MachineContext, text: string): Transition {
  // A change after the results re-checks every scheme with the new value.
  if (applyRevision(turn, ctx, text)) return evaluate(turn, ctx);
  const tokens = tokenize(text);
  const { groups } = ctx.lexicon;
  if (containsPhrase(tokens, groups.repeat)) {
    if (turn.state.results !== null) speakResults(turn, ctx, turn.state.results);
    return turn.succeed().speak('sms_offer').done();
  }
  if (containsPhrase(tokens, groups.documents)) return clarifyDocuments(turn.succeed(), ctx).speak('sms_offer').done();
  if (containsPhrase(tokens, groups.why)) return clarifyWhy(turn.succeed(), ctx).speak('sms_offer').done();

  const yes = containsPhrase(tokens, [...groups.yes, ...groups.ack]);
  const no = containsPhrase(tokens, groups.no);
  if (yes && !no) {
    const { preview, truncated } = buildSmsPreview(currentCards(turn, ctx), turn.state.lang, ctx.phrase);
    turn.succeed().moveTo('SMS_PREVIEW').emit({ type: 'SHOW_SMS', preview });
    if (truncated) turn.log({ type: 'sms_truncated' });
    return turn.speak('sms_shown').speak('goodbye').moveTo('CLOSED').update({ closedReason: 'finished' }).done();
  }
  if (no && !yes) {
    return turn.succeed().speak('goodbye').moveTo('CLOSED').update({ closedReason: 'finished' }).done();
  }
  const offer = turn.fail('invalid_answer');
  if (offer) turn.offerHelpline();
  return turn.speak('sms_offer').done();
}
