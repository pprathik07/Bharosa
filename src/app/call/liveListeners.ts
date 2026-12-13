/**
 * @name liveListeners.ts
 * @functionality Wires one call room to the live view: what Bharosa is doing (listening, thinking, speaking), her own speaking, and her words as LiveKit transcribes them.
 * @layer app (UI)
 * @see docs/voice-call.md (Call page), docs/decisions.md D72, D78
 */
import { RoomEvent } from 'livekit-client';
import type { Room, TextStreamReader } from 'livekit-client';
import type { LiveSpeech, Segment } from './liveSpeech';
import { TRANSCRIPTION_TOPIC, agentActivity, segmentOf } from './liveSpeech';

type Update = (change: (live: LiveSpeech) => LiveSpeech) => void;
/** Her words so far for one segment; never stored, never logged. */
export type Hear = (segment: Segment, text: string) => void;

async function readHeard(reader: TextStreamReader, segment: Segment, isCurrent: () => boolean, hear: Hear): Promise<void> {
  let text = '';
  try {
    for await (const chunk of reader) {
      text += chunk;
      if (!isCurrent()) return;
      hear(segment, text);
    }
  } catch {
    // The room closed mid-stream: the words already shown stay; nothing else to do.
  }
}

/** A room she already left can still fire late events; `isCurrent` keeps them off the next call. */
export function listenForLiveSpeech(room: Room, isCurrent: () => boolean, update: Update, hear: Hear): void {
  const mine = (identity: string): boolean => identity === room.localParticipant.identity;
  room.on(RoomEvent.ParticipantAttributesChanged, (_changed, participant) => {
    if (!isCurrent() || mine(participant.identity)) return;
    const agent = agentActivity(participant.attributes);
    update((live) => ({ ...live, agent }));
  });
  room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
    if (!isCurrent()) return;
    const speaking = speakers.some((p) => mine(p.identity));
    update((live) => ({ ...live, callerSpeaking: speaking }));
  });
  // Only her words: Bharosa's own lines come with each view from the turn service.
  room.registerTextStreamHandler(TRANSCRIPTION_TOPIC, (reader, participant) => {
    if (!mine(participant.identity)) return;
    void readHeard(reader, segmentOf(reader.info.attributes, reader.info.id), isCurrent, hear);
  });
}
