/**
 * @name cloudSpeechOutput.ts
 * @functionality Speaks with the browser's own voice when it has one, else plays a clip from the optional /api/tts route (Telugu in Chrome).
 * @layer adapters
 * @see docs/decisions.md D39
 */
import type { SpokenLine } from '../domain/outputs';
import type { Lang } from '../domain/types';
import type { SpeechOutput } from '../ports/speechOutput';

const SPEECH_URL = '/api/tts';
const CLIP_TIMEOUT_MS = 12000;

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

/** The parts of an audio element this adapter uses, so tests can stand in for a real one. */
export interface ClipPlayer {
  play(clip: Blob): Promise<void>;
  stop(): void;
}

/** Plays a clip with an <audio> element and resolves when it ends, fails, or is stopped. */
export class AudioElementPlayer implements ClipPlayer {
  private current: { audio: HTMLAudioElement; done: () => void } | null = null;

  play(clip: Blob): Promise<void> {
    this.stop();
    const url = URL.createObjectURL(clip);
    const audio = new Audio(url);
    return new Promise((resolve) => {
      const done = (): void => {
        URL.revokeObjectURL(url);
        if (this.current?.audio === audio) this.current = null;
        resolve();
      };
      this.current = { audio, done };
      audio.onended = done;
      audio.onerror = done;
      // Autoplay can be refused before the first tap; the reply text is on screen either way.
      audio.play().catch(done);
    });
  }

  stop(): void {
    if (this.current === null) return;
    const { audio, done } = this.current;
    audio.pause();
    done();
  }
}

/**
 * Browser voices are instant and free, so they win whenever the device has one (Hindi in Chrome);
 * the server clip is only for languages with no voice, and any failure leaves the reply as text.
 */
export class CloudSpeechOutput implements SpeechOutput {
  private enabled = false;

  constructor(
    private readonly local: SpeechOutput,
    private readonly player: ClipPlayer,
    private readonly fetchFn: FetchFn = (url, init) => fetch(url, init),
  ) {}

  /** Switched on once the dev server reports a speech key (D39). */
  enable(on: boolean): void {
    this.enabled = on;
  }

  canSpeak(lang: Lang): boolean {
    return this.local.canSpeak(lang) || this.enabled;
  }

  async speak(line: SpokenLine): Promise<void> {
    if (this.local.canSpeak(line.lang) || !this.enabled) return this.local.speak(line);
    const clip = await this.fetchClip(line);
    if (clip !== null) await this.player.play(clip);
  }

  cancel(): void {
    this.player.stop();
    this.local.cancel();
  }

  private async fetchClip(line: SpokenLine): Promise<Blob | null> {
    try {
      const response = await this.fetchFn(SPEECH_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: line.text, lang: line.lang }),
        signal: AbortSignal.timeout(CLIP_TIMEOUT_MS),
      });
      if (!response.ok || !(response.headers.get('content-type') ?? '').startsWith('audio/')) return null;
      return await response.blob();
    } catch {
      return null;
    }
  }
}
