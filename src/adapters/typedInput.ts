/**
 * @name typedInput.ts
 * @functionality Keyboard as a first-class input on the same port (channel "typed").
 * @layer adapters
 * @see AGENTS.md rule 6
 */
import type { Lang } from '../domain/types';
import type { SpeechInput, Transcript } from '../ports/speechInput';

/** The keyboard as a first-class input (AGENTS.md rule 6): same port, channel 'typed', no confidence score. */
export class TypedInput implements SpeechInput {
  private listeners: ((t: Transcript) => void)[] = [];
  private lang: Lang | null = null;

  isAvailable(): boolean {
    return true;
  }

  start(lang: Lang): void {
    this.lang = lang;
  }

  stop(): void {
    this.lang = null;
  }

  onTranscript(cb: (t: Transcript) => void): void {
    this.listeners.push(cb);
  }

  onError(): void {
    // Typing cannot fail the way a microphone can; nothing is ever reported here.
  }

  submit(text: string): void {
    const trimmed = text.trim();
    if (trimmed === '') return;
    const transcript: Transcript = { text: trimmed, confidence: null, lang: this.lang, channel: 'typed' };
    for (const cb of this.listeners) cb(transcript);
  }
}
