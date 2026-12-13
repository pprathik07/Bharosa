/**
 * @name webSpeechOutput.ts
 * @functionality Browser speech synthesis adapter with a safety timeout so a stuck voice never freezes the call.
 * @layer adapters
 * @see docs/system-design.md §3, docs/decisions.md D90, D122
 */
import type { SpokenLine } from '../domain/outputs';
import type { Lang } from '../domain/types';
import type { SpeechOutput } from '../ports/speechOutput';

interface VoiceLike {
  lang: string;
  name?: string;
}
interface UtteranceLike {
  lang: string;
  voice: VoiceLike | null;
  rate?: number;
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
/** A little slower than the engine's 1.0, for a first-time listener (D90). */
export const BROWSER_SPEECH_RATE = 0.9;
/** Slow pace from Set the voice (D111); still above a whisper so lines finish in a fair time. */
export const BROWSER_SPEECH_RATE_SLOW = 0.75;
/** Quiet after each line, so two lines never run together (D90). */
export const LINE_GAP_MS = 300;
/** Network voices: the least robotic voices browsers offer (D90). */
const NATURAL_VOICE = /google|natural|online/i;

/** Browser speech synthesis. With no voice for a language it stays silent; the text is always on screen. */
export class WebSpeechOutput implements SpeechOutput {
  private readonly synthesis: SynthesisLike | null;
  private readonly Utterance: UtteranceConstructor | null;
  private readonly speaking = new Set<UtteranceLike>();
  private readonly msPerChar: number;
  private rate = BROWSER_SPEECH_RATE;

  constructor(scope: object = globalThis, msPerChar = MS_PER_CHAR) {
    this.msPerChar = msPerChar;
    const s = scope as { speechSynthesis?: SynthesisLike; SpeechSynthesisUtterance?: UtteranceConstructor };
    this.synthesis = s.speechSynthesis ?? null;
    this.Utterance = s.SpeechSynthesisUtterance ?? null;
  }

  /** Browser pace from Set the voice; call TTS pace stays in agent/.env (D111). */
  setRate(rate: number): void {
    this.rate = rate;
  }

  /** A slower pace takes longer, so the bound stretches with it; otherwise the mic could reopen mid-line (D122). */
  private maxDurationMs(text: string): number {
    return Math.min(MIN_WAIT_MS + (text.length * this.msPerChar) / this.rate, MAX_WAIT_MS / this.rate);
  }

  private voiceFor(lang: Lang): VoiceLike | null {
    if (this.synthesis === null) return null;
    const forLang = this.synthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
    return forLang.find((v) => NATURAL_VOICE.test(v.name ?? '')) ?? forLang[0] ?? null;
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
    utterance.rate = this.rate;
    return new Promise((resolve) => {
      let settled = false;
      const finish = (): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.speaking.delete(utterance);
        setTimeout(resolve, LINE_GAP_MS);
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
