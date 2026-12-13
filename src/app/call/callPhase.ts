/**
 * @name callPhase.ts
 * @functionality The call page's phase as a pure function of room events: a hang-up ends, a lost room or an early exit is a drop, and nothing restarts a call by itself; and when the read-back's go-ahead button shows.
 * @layer app (UI)
 * @see docs/voice-call.md (Call page), docs/decisions.md D64, D118
 */
import type { StateName } from '../../domain/outputs';

export const CALL_PHASES = ['idle', 'connecting', 'live', 'ended', 'dropped', 'error', 'unavailable', 'no_agent'] as const;
export type CallPhase = (typeof CALL_PHASES)[number];

export type CallPhaseEvent =
  | { type: 'START' }
  | { type: 'CONNECTED' }
  | { type: 'CONNECT_FAILED' }
  | { type: 'SERVICE_DOWN' }
  | { type: 'HUNG_UP' }
  | { type: 'ROOM_LOST' }
  /** No agent joined the room within the wait (D83). */
  | { type: 'AGENT_TIMEOUT' }
  /** `finished`: the last view she saw was the closed session (goodbye, opt-out, time cap). */
  | { type: 'AGENT_LEFT'; finished: boolean };

const inCall = (phase: CallPhase): boolean => phase === 'connecting' || phase === 'live';

/**
 * Dropped, error, unavailable and no-agent are final on this page: she gets the browser flow's link, never an
 * automatic retry, so a bad network cannot loop (D64). Only her own tap restarts an ended call.
 */
export function nextCallPhase(phase: CallPhase, event: CallPhaseEvent): CallPhase {
  switch (event.type) {
    case 'START':
      return phase === 'idle' || phase === 'ended' ? 'connecting' : phase;
    case 'CONNECTED':
      return phase === 'connecting' ? 'live' : phase;
    case 'CONNECT_FAILED':
      return phase === 'connecting' ? 'error' : phase;
    case 'SERVICE_DOWN':
      return inCall(phase) ? 'unavailable' : phase;
    case 'HUNG_UP':
      return inCall(phase) ? 'ended' : phase;
    case 'ROOM_LOST':
      return inCall(phase) ? 'dropped' : phase;
    case 'AGENT_TIMEOUT':
      return inCall(phase) ? 'no_agent' : phase;
    case 'AGENT_LEFT':
      if (!inCall(phase)) return phase;
      return event.finished ? 'ended' : 'dropped';
  }
}

/** The read-back's go-ahead as one tap, only while she can still be heard: a tap cannot be misheard (D118). */
export function showsGoAhead(phase: CallPhase, state: StateName | null): boolean {
  return phase === 'live' && state === 'READBACK';
}
