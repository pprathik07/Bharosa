/**
 * @name simulatedInput.ts
 * @functionality Scripted microphone for tests and the prototype controls.
 * @layer adapters
 * @see docs/testing.md
 */
import type { Lang } from '../domain/types';
import type { SpeechInput, SpeechInputError, Transcript } from '../ports/speechInput';

const DEFAULT_CONFIDENCE = 0.9;

/** A scripted microphone for tests and demos: emits chosen transcripts through the real SpeechInput port. */
export class SimulatedInput implements SpeechInput {
  private transcriptListeners: ((t: Transcript) => void)[] = [];
  private errorListeners: ((e: SpeechInputError) => void)[] = [];
  private listeningLang: Lang | null = null;

  isAvailable(): boolean {
    return true;
  }

  start(lang: Lang): void {
    this.listeningLang = lang;
  }

  stop(): void {
    this.listeningLang = null;
  }

  onTranscript(cb: (t: Transcript) => void): void {
    this.transcriptListeners.push(cb);
  }

  onError(cb: (e: SpeechInputError) => void): void {
    this.errorListeners.push(cb);
  }

  say(text: string, confidence: number | null = DEFAULT_CONFIDENCE, channel: Transcript['channel'] = 'speech'): void {
    const transcript: Transcript = { text, confidence, lang: this.listeningLang, channel };
    for (const cb of this.transcriptListeners) cb(transcript);
  }

  fail(kind: SpeechInputError['kind']): void {
    for (const cb of this.errorListeners) cb({ kind });
  }
}
