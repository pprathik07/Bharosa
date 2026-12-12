/**
 * @name joinCall.ts
 * @functionality Joins the call room, then asks for the microphone; a refused microphone keeps the call so she can type (rule 6).
 * @layer app (UI)
 * @see docs/voice-call.md (Call page), docs/decisions.md D68
 */

export interface CallJoin {
  connect: () => Promise<void>;
  enableMic: () => Promise<unknown>;
}

export interface JoinedCall {
  micOn: boolean;
}

/** A failed room connection rejects; a refused or missing microphone only turns her voice off. */
export async function joinCall(join: CallJoin): Promise<JoinedCall> {
  await join.connect();
  try {
    await join.enableMic();
    return { micOn: true };
  } catch {
    return { micOn: false };
  }
}
