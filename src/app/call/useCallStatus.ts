/**
 * @name useCallStatus.ts
 * @functionality Asks the dev server once whether a call is possible here (switched on, keys present, turn service up).
 * @layer app (UI)
 * @see docs/voice-call.md, docs/decisions.md D61
 */
import { useEffect, useState } from 'react';

/** What stops the call; null when it is ready (D83). */
export type CallBlocker = 'keys' | 'turn' | null;

/** The one line that says what is missing, used by the call page and the header's greyed-out Call mode. */
export function blockerNotice(blocker: Exclude<CallBlocker, null>): 'ui_call_needs_keys' | 'ui_call_turn_down' {
  return blocker === 'turn' ? 'ui_call_turn_down' : 'ui_call_needs_keys';
}

export interface CallStatus {
  enabled: boolean;
  livekitKeys: boolean;
  turnService: boolean;
  ready: boolean;
  /** What stops the call: LiveKit keys, or the turn service (D83). */
  blocker: CallBlocker;
  /** Seconds to wait for Bharosa to join before saying it did not (D83). */
  agentWaitSeconds: number;
}

export const NOT_READY: CallStatus = { enabled: false, livekitKeys: false, turnService: false, ready: false, blocker: 'keys', agentWaitSeconds: 15 };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** Anything the page cannot read is "not ready, keys missing": it never draws unchecked data. */
export function readCallStatus(body: unknown): CallStatus {
  if (!isRecord(body)) return NOT_READY;
  const { enabled, livekitKeys, turnService, ready, blocker, agentWaitSeconds } = body;
  const flags = [enabled, livekitKeys, turnService, ready].every((v) => typeof v === 'boolean');
  const knownBlocker = blocker === 'keys' || blocker === 'turn' || blocker === null;
  const wait = typeof agentWaitSeconds === 'number' && agentWaitSeconds > 0;
  if (!flags || !knownBlocker || !wait) return NOT_READY;
  return { enabled: enabled === true, livekitKeys: livekitKeys === true, turnService: turnService === true, ready: ready === true, blocker, agentWaitSeconds };
}

const STATUS_TIMEOUT_MS = 3000;

/**
 * Null until the server has answered, so nothing claims the call is broken before it was asked.
 * The static build has no route: that reads as "not ready", and the browser flow carries on (N10).
 */
export function useCallStatus(): CallStatus | null {
  const [status, setStatus] = useState<CallStatus | null>(null);
  useEffect(() => {
    let live = true;
    // `/` waits on this answer (D112), so a server that never replies must not leave a blank page.
    fetch('/api/call/status', { signal: AbortSignal.timeout(STATUS_TIMEOUT_MS) })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: unknown) => {
        if (live) setStatus(readCallStatus(body));
      })
      .catch(() => {
        if (live) setStatus(NOT_READY);
      });
    return () => {
      live = false;
    };
  }, []);
  return status;
}
