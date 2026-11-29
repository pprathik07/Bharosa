/**
 * @name webSpeechOutput.ts
 * @functionality Browser speech synthesis adapter with a safety timeout so a stuck voice never freezes the call.
 * @layer adapters
 * @see docs/system-design.md §3
 */
import type { SpokenLine } from '../domain/outputs';
import type { Lang } from '../domain/types';
import type { SpeechOutput } from '../ports/speechOutput';

interface VoiceLike {
  lang: string;
}
interface UtteranceLike {
  lang: string;
  voice: VoiceLike | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}
interface SynthesisLike {
  getVoices(): VoiceLike[];
  speak(utterance: UtteranceLike): void;
  cancel(): void;
}
type UtteranceConstructor = new (text: string) => UtteranceLike;

// Generous upper bound on speaking time: slow speech is about 12 characters a second.
const MS_PER_CHAR = 90;
const MIN_WAIT_MS = 1500;
const MAX_WAIT_MS = 20000;

/** Browser speech synthesis. With no voice for a language it stays silent; the text is always on screen. */
export class WebSpeechOutput implements SpeechOutput {
  private readonly synthesis: SynthesisLike | null;
  private readonly Utterance: UtteranceConstructor | null;
  private readonly speaking = new Set<UtteranceLike>();
  private readonly msPerChar: number;

  constructor(scope: object = globalThis, msPerChar = MS_PER_CHAR) {
    this.msPerChar = msPerChar;
    const s = scope as { speechSynthesis?: SynthesisLike; SpeechSynthesisUtterance?: UtteranceConstructor };
    this.synthesis = s.speechSynthesis ?? null;
    this.Utterance = s.SpeechSynthesisUtterance ?? null;
  }

  private maxDurationMs(text: string): number {
    return Math.min(MIN_WAIT_MS + text.length * this.msPerChar, MAX_WAIT_MS);
  }

  private voiceFor(lang: Lang): VoiceLike | null {
    if (this.synthesis === null) return null;
    return this.synthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang)) ?? null;
  }

  canSpeak(lang: Lang): boolean {
    return this.voiceFor(lang) !== null && this.Utterance !== null;
  }

  speak(line: SpokenLine): Promise<void> {
    const voice = this.voiceFor(line.lang);
    if (this.synthesis === null || this.Utterance === null || voice === null) return Promise.resolve();
    const synthesis = this.synthesis;
    const utterance = new this.Utterance(line.text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    return new Promise((resolve) => {
      let settled = false;
      const finish = (): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.speaking.delete(utterance);
        resolve();
      };
      // Some engines never fire 'end' (or drop the utterance); a stuck voice must not freeze the conversation.
      const timer = setTimeout(finish, this.maxDurationMs(line.text));
      utterance.onend = finish;
      utterance.onerror = finish;
      // Holding a reference stops the utterance being garbage-collected mid-speech (a known Chrome issue).
      this.speaking.add(utterance);
      synthesis.speak(utterance);
    });
  }

  cancel(): void {
    this.synthesis?.cancel();
  }
}
