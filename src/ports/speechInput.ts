/**
 * @name speechInput.ts
 * @functionality SpeechInput port: what any microphone, keyboard or phone line must provide.
 * @layer ports (interfaces)
 * @see docs/architecture.md §Ports
 */
import type { Lang } from '../domain/types';

export interface Transcript {
  text: string;
  confidence: number | null;
  lang: Lang | null;
  channel: 'speech' | 'typed';
}

export interface SpeechInputError {
  kind: 'no_speech' | 'not_allowed' | 'unsupported' | 'network' | 'unknown';
}

export interface SpeechInput {
  isAvailable(): boolean;
  start(lang: Lang): void;
  stop(): void;
  onTranscript(cb: (t: Transcript) => void): void;
  onError(cb: (e: SpeechInputError) => void): void;
}
