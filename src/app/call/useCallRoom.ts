/**
 * @name useCallRoom.ts
 * @functionality Joins a LiveKit room for one call: gets a token, sends her microphone when the browser allows it, plays Bharosa, keeps the latest view from `bharosa.view` and the conversation so far.
 * @layer app (UI)
 * @see docs/voice-call.md (Call page), docs/decisions.md D46, D61, D64, D68, D72, D76, D78, D83
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';
import type { AudioCaptureOptions, RemoteTrack } from 'livekit-client';
import type { CallView } from '../../conversation/callContract';
import { CallMessageSchema, TYPED_TOPIC, VIEW_TOPIC } from '../../conversation/callContract';
import type { Lang } from '../../domain/types';
import type { CallPhase, CallPhaseEvent } from './callPhase';
import { nextCallPhase } from './callPhase';
import type { Conversation } from './conversation';
import { EMPTY_CONVERSATION, withBharosaLines, withCallerWords, withTyped } from './conversation';
import { joinCall } from './joinCall';
import { listenForLiveSpeech } from './liveListeners';
import type { LiveSpeech } from './liveSpeech';
import { QUIET } from './liveSpeech';

export interface CallRoom {
  phase: CallPhase;
  view: CallView | null;
  /** False once the browser refused the microphone: the call goes on, typed only (D68). */
  micOn: boolean;
  /** Who is speaking right now (D72). */
  live: LiveSpeech;
  /** Bharosa's lines and her words, in order, hers updating as she speaks (D78). */
  conversation: Conversation;
  start: () => void;
  end: () => void;
  sendText: (text: string) => void;
}

const MIC_CAPTURE: AudioCaptureOptions = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

interface TokenReply {
  url: string;
  token: string;
}

function isTokenReply(value: unknown): value is TokenReply {
  return typeof value === 'object' && value !== null && 'url' in value && 'token' in value && typeof value.url === 'string' && typeof value.token === 'string';
}

async function fetchToken(lang: Lang): Promise<TokenReply> {
  const res = await fetch(`/api/livekit/token?lang=${lang}`);
  const body: unknown = res.ok ? await res.json() : null;
  if (!isTokenReply(body)) throw new Error('no token');
  return body;
}

/** Anything on the topic that does not parse is ignored: the page never draws unchecked data. */
function readMessage(payload: Uint8Array): ReturnType<typeof CallMessageSchema.safeParse> | null {
  try {
    return CallMessageSchema.safeParse(JSON.parse(new TextDecoder().decode(payload)));
  } catch {
    return null;
  }
}

export function useCallRoom(lang: Lang, agentWaitSeconds: number): CallRoom {
  const [phase, setPhase] = useState<CallPhase>('idle');
  const [view, setView] = useState<CallView | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [live, setLive] = useState<LiveSpeech>(QUIET);
  const [conversation, setConversation] = useState<Conversation>(EMPTY_CONVERSATION);
  const roomRef = useRef<Room | null>(null);
  const audioRef = useRef<HTMLMediaElement[]>([]);
  // Read inside LiveKit callbacks, which outlive the render that made them.
  const finishedRef = useRef(false);
  const agentWaitRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const send = useCallback((event: CallPhaseEvent) => {
    setPhase((current) => nextCallPhase(current, event));
  }, []);

  const cleanUp = useCallback(() => {
    if (agentWaitRef.current !== null) clearTimeout(agentWaitRef.current);
    agentWaitRef.current = null;
    setLive(QUIET);
    for (const el of audioRef.current) el.remove();
    audioRef.current = [];
    const room = roomRef.current;
    roomRef.current = null;
    if (room !== null) void room.disconnect();
  }, []);

  const start = useCallback(() => {
    send({ type: 'START' });
    setView(null);
    setMicOn(true);
    setLive(QUIET);
    setConversation(EMPTY_CONVERSATION);
    finishedRef.current = false;
    const room = new Room();
    roomRef.current = room;
    // A room she already left can still fire late events; they must never touch the next call.
    const current = (): boolean => roomRef.current === room;
    room.on(RoomEvent.DataReceived, (payload: Uint8Array, _participant, _kind, topic?: string) => {
      if (topic !== VIEW_TOPIC || !current()) return;
      const parsed = readMessage(payload);
      if (parsed === null || !parsed.success) return;
      if (parsed.data.kind === 'unavailable') send({ type: 'SERVICE_DOWN' });
      else {
        const next = parsed.data.view;
        finishedRef.current = next.state === 'CLOSED';
        setView(next);
        setConversation((c) => withBharosaLines(c, next.lines));
      }
    });
    listenForLiveSpeech(room, current, setLive, (segment, text) => {
      setConversation((c) => withCallerWords(c, segment, text));
    });
    // Bharosa has joined once anyone else is in the room; until then the wait below is running (D83).
    const agentJoined = (): void => {
      if (agentWaitRef.current !== null) clearTimeout(agentWaitRef.current);
      agentWaitRef.current = null;
    };
    room.on(RoomEvent.ParticipantConnected, agentJoined);
    room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
      if (track.kind !== Track.Kind.Audio) return;
      const el = track.attach();
      audioRef.current.push(el);
      document.body.appendChild(el);
    });
    // LiveKit retries the connection itself first; once it gives up, the call is dropped, never redialled (D64).
    room.on(RoomEvent.Disconnected, () => {
      if (!current()) return;
      cleanUp();
      send({ type: 'ROOM_LOST' });
    });
    // Bharosa leaves after its last line (goodbye, time cap); leaving before the session closed is a drop.
    room.on(RoomEvent.ParticipantDisconnected, () => {
      if (!current()) return;
      cleanUp();
      send({ type: 'AGENT_LEFT', finished: finishedRef.current });
    });
    fetchToken(lang)
      .then(async ({ url, token }) => {
        const joined = await joinCall({
          connect: () => room.connect(url, token),
          // Asked for explicitly: Bharosa's voice from her speaker must not come back as her answer (D76).
          enableMic: () => room.localParticipant.setMicrophoneEnabled(true, MIC_CAPTURE),
        });
        if (!current()) return;
        setMicOn(joined.micOn);
        send({ type: 'CONNECTED' });
        if (room.remoteParticipants.size === 0) {
          agentWaitRef.current = setTimeout(() => {
            if (!current()) return;
            cleanUp();
            send({ type: 'AGENT_TIMEOUT' });
          }, agentWaitSeconds * 1000);
        }
      })
      .catch(() => {
        if (!current()) return;
        cleanUp();
        send({ type: 'CONNECT_FAILED' });
      });
  }, [agentWaitSeconds, cleanUp, lang, send]);

  // Her hang-up is recorded before the room closes, so the disconnect that follows reads as an end.
  const end = useCallback(() => {
    send({ type: 'HUNG_UP' });
    cleanUp();
  }, [cleanUp, send]);

  const sendText = useCallback((text: string) => {
    const room = roomRef.current;
    if (room === null || text.trim() === '') return;
    const payload = new TextEncoder().encode(JSON.stringify({ text: text.trim() }));
    void room.localParticipant.publishData(payload, { reliable: true, topic: TYPED_TOPIC });
    setConversation((c) => withTyped(c, text));
  }, []);

  useEffect(() => cleanUp, [cleanUp]);

  return { phase, view, micOn, live, conversation, start, end, sendText };
}
