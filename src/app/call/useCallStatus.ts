/**
 * @name useCallStatus.ts
 * @functionality Asks the dev server once whether a call is possible here (switched on, keys present, turn service up).
 * @layer app (UI)
 * @see docs/voice-call.md, docs/decisions.md D61
 */
import { useEffect, useState } from 'react';

export interface CallStatus {
  enabled: boolean;
  livekitKeys: boolean;
  turnService: boolean;
  ready: boolean;
}

const NOT_READY: CallStatus = { enabled: false, livekitKeys: false, turnService: false, ready: false };

function isCallStatus(value: unknown): value is CallStatus {
  return typeof value === 'object' && value !== null && 'ready' in value && typeof value.ready === 'boolean';
}

/** The static build has no route: that reads as "not ready", and the browser flow carries on (N10). */
export function useCallStatus(): CallStatus {
  const [status, setStatus] = useState<CallStatus>(NOT_READY);
  useEffect(() => {
    let live = true;
    fetch('/api/call/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((body: unknown) => {
        if (live && isCallStatus(body)) setStatus(body);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return status;
}
