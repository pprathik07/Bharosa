/**
 * @name machine.ts
 * @functionality The conversation reducer: (state, event) to { state, effects }. Runs the global guards, then routes to the stage handler.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md
 */
import { requiredFacts } from '../domain/requiredFacts';
import type { FactKey } from '../domain/types';
import type { SpeechInputError } from '../ports/speechInput';
import type { SessionEvent } from './events';
import { confirm, describe } from './handlers/confirm';
import { readbackReply, readbackSilence } from './handlers/readback';
import { smsReply } from './handlers/results';
import { isAsrJunk } from './asrJunk';
import { enterReadback } from './handlers/readback';
import { detectLanguage, explicitSwitch, silentSwitch } from './language';
import { isOptOut } from './optOut';
import type { SessionState } from './state';
import type { MachineContext, Transition } from './turn';
import { isLowConfidence, isRepeatRequest, lowConfidence, Turn } from './turn';

export type { MachineContext, Transition } from './turn';

function optOut(turn: Turn, text: string): Transition {
  const lang = detectLanguage(text, turn.state.lang);
  if (lang !== turn.state.lang) turn.log({ type: 'language', lang });
  return turn
    .update({ lang })
    .log({ type: 'opt_out' })
    .speak('opt_out_ack')
    .emit({ type: 'STOP_LISTENING' })
    .moveTo('CLOSED')
    .update({ closedReason: 'opt_out', factQueue: [], currentFact: null })
    .done();
}

function onTranscript(state: SessionState, event: Extract<SessionEvent, { type: 'USER_TRANSCRIPT' }>, ctx: MachineContext): Transition {
  const { transcript } = event;
  const turn = new Turn(state, ctx);
  // Opt-out runs before the confidence check: an unclear "stop" still stops.
  if (isOptOut(transcript.text, ctx.lexicon)) return optOut(turn, transcript.text);
  if (isLowConfidence(transcript)) return lowConfidence(turn);
  // A recogniser fragment ("hmm", one letter, another script) is an unheard turn, never an answer (D58).
  if (transcript.channel === 'speech' && isAsrJunk(transcript.text, ctx.lexicon)) return lowConfidence(turn);

  const asked = explicitSwitch(transcript.text, ctx.lexicon);
  if (asked !== null) {
    if (asked !== state.lang) turn.log({ type: 'language', lang: asked });
    return restatePrompt(turn.update({ lang: asked, langCandidate: null }), ctx);
  }
  const firstDescription = state.state === 'GREETING' || state.state === 'DESCRIBE';
  const choice = silentSwitch(transcript.text, state.lang, state.langCandidate, transcript.confidence, firstDescription);
  if (choice.lang !== state.lang) turn.log({ type: 'language', lang: choice.lang });
  turn.update({ lang: choice.lang, langCandidate: choice.candidate });

  // A repeat request (in any language) while a question is open says it again; it is not a failed answer.
  if ((state.state === 'DESCRIBE' || state.state === 'CONFIRM_FACT') && isRepeatRequest(transcript.text, ctx.lexicon)) {
    return state.state === 'CONFIRM_FACT' && state.currentFact !== null ? turn.ask(state.currentFact).done() : turn.speak('greeting').done();
  }

  switch (state.state) {
    case 'GREETING':
      return describe(turn.moveTo('DESCRIBE'), ctx, transcript, event);
    case 'DESCRIBE':
      return describe(turn, ctx, transcript, event);
    case 'CONFIRM_FACT':
      return confirm(turn, ctx, transcript);
    case 'READBACK':
      return readbackReply(turn, ctx, transcript.text, transcript.channel === 'typed' ? 'typed' : 'speech');
    case 'RESULTS':
    case 'SMS_OFFER':
      return smsReply(turn, ctx, transcript.text);
    case 'SMS_PREVIEW':
      return turn.speak('goodbye').moveTo('CLOSED').update({ closedReason: 'finished' }).done();
    case 'CLOSED':
      return { state, effects: [] };
  }
}

/** After an explicit language request: the same prompt again, now in her language (D58). */
function restatePrompt(turn: Turn, ctx: MachineContext): Transition {
  const { state } = turn;
  switch (state.state) {
    case 'GREETING':
    case 'DESCRIBE':
      return turn.moveTo('DESCRIBE').speak('greeting').done();
    case 'CONFIRM_FACT':
      return state.currentFact === null ? turn.done() : turn.ask(state.currentFact).done();
    case 'READBACK':
      return enterReadback(turn, ctx);
    case 'RESULTS':
    case 'SMS_OFFER':
      return turn.speak('sms_offer').done();
    case 'SMS_PREVIEW':
    case 'CLOSED':
      return turn.done();
  }
}

function onError(state: SessionState, error: SpeechInputError, ctx: MachineContext): Transition {
  const turn = new Turn(state, ctx);
  // A blocked or missing microphone is not the user's failure: point to typing instead.
  if (error.kind === 'not_allowed' || error.kind === 'unsupported') return turn.emit({ type: 'SHOW_INPUT_HELP' }).done();
  // No speech after the read-back is "nothing to correct" (D45).
  if (error.kind === 'no_speech' && state.state === 'READBACK') return readbackSilence(turn, ctx);
  return lowConfidence(turn);
}

/** Silence after a question (D45, D51): "no correction" at the read-back, an unheard turn anywhere else. */
function onNoReply(state: SessionState, ctx: MachineContext): Transition {
  const turn = new Turn(state, ctx);
  if (state.state === 'READBACK') return readbackSilence(turn, ctx);
  return lowConfidence(turn);
}

// The value she gave stays until her new answer replaces it, so results never lose a fact mid-change.
function reopen(state: SessionState, fact: FactKey, ctx: MachineContext): Transition {
  const answering = state.state === 'CONFIRM_FACT' || state.state === 'READBACK' || state.state === 'RESULTS' || state.state === 'SMS_OFFER';
  if (!answering || !requiredFacts(ctx.schemes).includes(fact)) return { state, effects: [] };
  const rest = state.state === 'CONFIRM_FACT' ? state.factQueue.filter((f) => f !== fact) : [];
  return new Turn(state, ctx)
    .update({ factQueue: [fact, ...rest], currentFact: fact, consecutiveFailures: 0, awaitingAgesFor: null })
    .moveTo('CONFIRM_FACT')
    .ask(fact)
    .done();
}

export function reduce(state: SessionState, event: SessionEvent, ctx: MachineContext): Transition {
  if (state.state === 'CLOSED') return { state, effects: [] };
  switch (event.type) {
    case 'SESSION_START':
      if (state.state !== 'GREETING') return { state, effects: [] };
      return new Turn(state, ctx).speak('greeting').moveTo('DESCRIBE').done();
    case 'USER_TRANSCRIPT':
      return onTranscript(state, event, ctx);
    case 'USER_ERROR':
      return onError(state, event.error, ctx);
    case 'REOPEN_FACT':
      return reopen(state, event.fact, ctx);
    case 'NO_REPLY':
      return onNoReply(state, ctx);
  }
}
