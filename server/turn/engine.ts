/**
 * @name engine.ts
 * @functionality Maps one `/turn` event onto the same reducer the web app uses (channel 'call') and turns its effects into lines and a view.
 * @layer turnservice
 * @see docs/voice-call.md (event mapping), docs/decisions.md D46, D49, D61, D94, D95
 */
import type { CallLine, CallView, TurnRequest, TurnResponse } from '../../src/conversation/callContract';
import type { ClipManifest } from '../../src/conversation/clips';
import { approvedClip } from '../../src/conversation/clips';
import { mixesIndicScripts } from '../../src/conversation/language';
import type { Effect } from '../../src/conversation/effects';
import type { SessionEvent } from '../../src/conversation/events';
import type { MachineContext } from '../../src/conversation/machine';
import { reduce } from '../../src/conversation/machine';
import { smoothEffects } from '../../src/conversation/smoothLines';
import { initialState } from '../../src/conversation/state';
import type { PhraseKey, SpokenLine } from '../../src/domain/outputs';
import type { Lang } from '../../src/domain/types';
import type { LogEvent } from '../../src/ports/logger';
import { mergeAcknowledgements } from './callLines';
import type { CallSession, DailyCallCount, SessionStore } from './sessions';

/** Two silences in a row (outside the read-back) end the call politely (D51). */
const SILENCES_BEFORE_CLOSE = 2;

export interface TurnDeps {
  store: SessionStore;
  daily: DailyCallCount;
  ctx: MachineContext;
  clips: ClipManifest;
  defaultLang: Lang;
  log: (event: LogEvent) => void;
}

export type TurnOutcome = { status: 200; body: TurnResponse } | { status: 404 | 503; body: { error: 'no_session' | 'busy' } };

interface Step {
  lines: SpokenLine[];
  end: boolean;
}

export function toCallLine(line: SpokenLine, clips: ClipManifest): CallLine {
  return { key: line.key, lang: line.lang, text: line.text, clip: approvedClip(line, clips)?.file ?? null, speak: !mixesIndicScripts(line.text) };
}

/** Runs the effects the way the web hook does, except nothing is spoken here: the agent speaks the lines. */
function runEffects(session: CallSession, effects: readonly Effect[], log: TurnDeps['log']): SpokenLine[] {
  const lines: SpokenLine[] = [];
  for (const effect of effects) {
    if (effect.type === 'SPEAK') lines.push(effect.line);
    if (effect.type === 'SHOW_FACTS') session.view.facts = effect.rows;
    if (effect.type === 'SHOW_RESULTS') session.view.results = effect.cards;
    if (effect.type === 'SHOW_SMS') session.view.sms = effect.preview;
    if (effect.type === 'LOG') log(effect.event);
  }
  return lines;
}

function step(session: CallSession, event: SessionEvent, deps: TurnDeps): Step {
  const next = reduce(session.state, event, deps.ctx);
  session.state = next.state;
  const lines = runEffects(session, smoothEffects(next.effects, deps.ctx.phrase, next.state.lang), deps.log);
  return { lines, end: next.state.state === 'CLOSED' };
}

function say(session: CallSession, key: PhraseKey, deps: TurnDeps): SpokenLine {
  return deps.ctx.phrase(key, session.state.lang);
}

function onNoReply(session: CallSession, deps: TurnDeps): Step {
  // In the read-back silence means "no correction" and is never counted as a failure (D45).
  if (session.state.state === 'READBACK') return step(session, { type: 'NO_REPLY' }, deps);
  session.silences += 1;
  if (session.silences >= SILENCES_BEFORE_CLOSE) return { lines: [say(session, 'call_silence_close', deps)], end: true };
  return step(session, { type: 'NO_REPLY' }, deps);
}

function onEvent(session: CallSession, event: TurnRequest['event'], deps: TurnDeps): Step {
  switch (event.type) {
    case 'START': {
      // The disclosure always comes first and the agent never lets it be interrupted (D50).
      const started = step(session, { type: 'SESSION_START' }, deps);
      return { lines: [say(session, 'call_disclosure', deps), ...started.lines], end: started.end };
    }
    case 'TRANSCRIPT': {
      session.silences = 0;
      const transcript = { text: event.text, confidence: event.confidence, lang: null, channel: event.channel };
      return step(session, { type: 'USER_TRANSCRIPT', transcript }, deps);
    }
    case 'NO_REPLY':
      return onNoReply(session, deps);
    case 'ERROR':
      // The recogniser failed: ask her to type on the call page (voice-call.md).
      return { lines: [say(session, 'call_cant_hear', deps)], end: false };
    case 'TIME_UP':
      return { lines: [say(session, 'call_time_up', deps)], end: true };
    case 'END':
      return { lines: [], end: true };
  }
}

function respond(id: string, session: CallSession, result: Step, deps: TurnDeps): TurnResponse {
  const lines = mergeAcknowledgements(result.lines.map((line) => toCallLine(line, deps.clips)));
  const { state } = session;
  // Time-up, the silence close and the daily cap end the call outside the reducer; the page must still
  // see a closed call, or Bharosa leaving reads as a dropped line (D64).
  const shown = result.end ? 'CLOSED' : state.state;
  const view: CallView = { ...session.view, lang: state.lang, state: shown, currentFact: state.currentFact, skipped: state.skipped, lines };
  const notice = toCallLine(say(session, 'call_service_down', deps), deps.clips);
  return { sessionId: id, state: shown, lines, view, notice, end: result.end };
}

export function handleTurn(request: TurnRequest, deps: TurnDeps): TurnOutcome {
  const { sessionId: id, event } = request;
  const lang = request.lang ?? deps.defaultLang;
  if (event.type === 'START' && !deps.daily.tryStart()) {
    // Over the day's cap: one fixed line, and no session is ever kept (D61).
    const transient: CallSession = { state: initialState(lang), view: { facts: [], results: null, sms: null }, silences: 0, lastSeen: 0 };
    return { status: 200, body: respond(id, transient, { lines: [say(transient, 'call_cap_reached', deps)], end: true }, deps) };
  }
  const session = event.type === 'START' ? deps.store.create(id, initialState(lang)) : deps.store.get(id);
  if (session === null) return event.type === 'START' ? { status: 503, body: { error: 'busy' } } : { status: 404, body: { error: 'no_session' } };
  deps.store.touch(session);
  const result = onEvent(session, event, deps);
  const body = respond(id, session, result, deps);
  if (body.end) deps.store.delete(id);
  return { status: 200, body };
}
