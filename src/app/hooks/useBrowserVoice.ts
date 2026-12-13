/**
 * @name useBrowserVoice.ts
 * @functionality Browser Set the voice prefs: read aloud on/off and pace rate on the device voice adapter (D111).
 * @layer app (UI)
 * @see docs/decisions.md D90, D111
 */
import { useCallback, useRef, useState } from 'react';
import type { SessionPorts } from './sessionPorts';

export interface BrowserVoiceControls {
  readAloud: boolean;
  setReadAloud: (on: boolean) => void;
  setSpeechRate: (rate: number) => void;
  /** True when the next speakTurn should play audio. */
  shouldSpeak: () => boolean;
}

export function useBrowserVoice(ports: SessionPorts): BrowserVoiceControls {
  const [readAloud, setReadAloudState] = useState(true);
  const readAloudRef = useRef(true);
  const setReadAloud = useCallback(
    (on: boolean) => {
      readAloudRef.current = on;
      setReadAloudState(on);
      if (!on) {
        ports.voice.cancel();
        ports.clips.cancel();
      }
    },
    [ports],
  );
  const setSpeechRate = useCallback(
    (rate: number) => {
      ports.deviceVoice?.setRate(rate);
    },
    [ports],
  );
  const shouldSpeak = useCallback(() => readAloudRef.current, []);
  return { readAloud, setReadAloud, setSpeechRate, shouldSpeak };
}
