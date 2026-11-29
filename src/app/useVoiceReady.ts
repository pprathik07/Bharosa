/**
 * @name useVoiceReady.ts
 * @functionality Tells the UI whether this device has a voice for the call's language, so a silent call is explained.
 * @layer app (UI)
 * @see docs/decisions.md D38
 */
import { useEffect, useMemo, useState } from 'react';
import { WebSpeechOutput } from '../adapters/webSpeechOutput';
import type { Lang } from '../domain/types';

/** Voices load asynchronously in most browsers, so the answer is re-checked when the list changes. */
export function useVoiceReady(lang: Lang): boolean {
  const output = useMemo(() => new WebSpeechOutput(), []);
  const [, setVersion] = useState(0);
  useEffect(() => {
    if (!('speechSynthesis' in globalThis)) return undefined;
    const bump = (): void => {
      setVersion((v) => v + 1);
    };
    speechSynthesis.addEventListener('voiceschanged', bump);
    return () => {
      speechSynthesis.removeEventListener('voiceschanged', bump);
    };
  }, []);
  return output.canSpeak(lang);
}
