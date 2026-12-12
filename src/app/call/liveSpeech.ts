/**
 * @name liveSpeech.ts
 * @functionality Who is speaking right now, and which transcription segment a stream of her words belongs to; display only.
 * @layer app (UI)
 * @see docs/voice-call.md (Call page), docs/decisions.md D72, D78
 */

/** LiveKit Agents publishes both speakers' words on this text-stream topic. */
export const TRANSCRIPTION_TOPIC = 'lk.transcription';
const AGENT_STATE = 'lk.agent.state';
const SEGMENT_ID = 'lk.segment_id';
const FINAL = 'lk.transcription_final';

export interface Segment {
  segmentId: string;
  final: boolean;
}

export interface LiveSpeech {
  agentSpeaking: boolean;
  callerSpeaking: boolean;
}

export const QUIET: LiveSpeech = { agentSpeaking: false, callerSpeaking: false };

export function agentIsSpeaking(attributes: Readonly<Record<string, string>>): boolean {
  return attributes[AGENT_STATE] === 'speaking';
}

export function segmentOf(attributes: Readonly<Record<string, string>> | undefined, streamId: string): Segment {
  return { segmentId: attributes?.[SEGMENT_ID] ?? streamId, final: attributes?.[FINAL] === 'true' };
}
