/**
 * @name webSpeechInput.ts
 * @functionality Browser speech recognition adapter: tap-to-talk, te-IN/hi-IN/en-IN, live interim words.
 * @layer adapters
 * @see D15
 */
import type { Lang } from '../domain/types';
import type { SpeechInput, SpeechInputError, Transcript } from '../ports/speechInput';

// Minimal shapes of the Web Speech API; TypeScript's DOM library does not ship them.
interface RecognitionAlternative {
  transcript: string;
  confidence: number;
}
interface RecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: RecognitionAlternative | undefined;
}
interface RecognitionResultList {
  readonly length: number;
  [index: number]: RecognitionResult | undefined;
}
export interface RecognitionEventLike {
  results: RecognitionResultList;
}
export interface RecognitionErrorLike {
  error: string;
}
export interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionEventLike) => void) | null;
  onerror: ((e: RecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
export type RecognitionConstructor = new () => RecognitionLike;

const LANG_CODES: Readonly<Record<Lang, string>> = { te: 'te-IN', hi: 'hi-IN', en: 'en-IN' };

export function findRecognition(scope: object): RecognitionConstructor | null {
  const candidates = scope as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
  return candidates.SpeechRecognition ?? candidates.webkitSpeechRecognition ?? null;
}

function errorKind(code: string): SpeechInputError['kind'] {
  switch (code) {
    case 'no-speech':
      return 'no_speech';
    case 'not-allowed':
    case 'service-not-allowed':
    case 'audio-capture':
      return 'not_allowed';
    case 'network':
      return 'network';
    case 'language-not-supported':
      return 'unsupported';
    default:
      return 'unknown';
  }
}

/** Browser speech recognition: tap-to-talk, one utterance per tap, no barge-in (D15). */
export class WebSpeechInput implements SpeechInput {
  private readonly Recognition: RecognitionConstructor | null;
  private active: RecognitionLike | null = null;
  private transcriptListeners: ((t: Transcript) => void)[] = [];
  private errorListeners: ((e: SpeechInputError) => void)[] = [];
  private interimListeners: ((text: string) => void)[] = [];

  constructor(scope: object = globalThis) {
    this.Recognition = findRecognition(scope);
  }

  isAvailable(): boolean {
    return this.Recognition !== null;
  }

  start(lang: Lang): void {
    if (this.Recognition === null) {
      this.emitError({ kind: 'unsupported' });
      return;
    }
    this.stop();
    const recognition = new this.Recognition();
    recognition.lang = LANG_CODES[lang];
    recognition.continuous = false;
    // Interim words are shown live so she sees she is being heard; only the final result is acted on.
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      this.handleResult(event, lang);
    };
    recognition.onerror = (event) => {
      // 'aborted' is our own stop() call, not a failure.
      if (event.error !== 'aborted') this.emitError({ kind: errorKind(event.error) });
    };
    recognition.onend = () => {
      if (this.active === recognition) this.active = null;
    };
    this.active = recognition;
    recognition.start();
  }

  stop(): void {
    const current = this.active;
    this.active = null;
    current?.abort();
  }

  onTranscript(cb: (t: Transcript) => void): void {
    this.transcriptListeners.push(cb);
  }

  onError(cb: (e: SpeechInputError) => void): void {
    this.errorListeners.push(cb);
  }

  /** Words heard so far in the current utterance; display only, never sent to the conversation. */
  onInterim(cb: (text: string) => void): void {
    this.interimListeners.push(cb);
  }

  private handleResult(event: RecognitionEventLike, lang: Lang): void {
    let interim = '';
    for (let i = 0; i < event.results.length; i += 1) {
      const result = event.results[i];
      const best = result?.[0];
      if (result === undefined || best === undefined) continue;
      if (!result.isFinal) {
        interim += best.transcript;
        continue;
      }
      const transcript: Transcript = { text: best.transcript, confidence: best.confidence, lang, channel: 'speech' };
      for (const cb of this.transcriptListeners) cb(transcript);
    }
    if (interim !== '') for (const cb of this.interimListeners) cb(interim);
  }

  private emitError(error: SpeechInputError): void {
    for (const cb of this.errorListeners) cb(error);
  }
}
