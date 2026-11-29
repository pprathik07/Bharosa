/**
 * @name textOnlyOutput.ts
 * @functionality Silent speech output for browsers with no voices; text is always on screen.
 * @layer adapters
 * @see docs/architecture.md
 */
import type { SpeechOutput } from '../ports/speechOutput';

/** Silent output for browsers without voices, and for tests; the reply text is shown on screen anyway. */
export class TextOnlyOutput implements SpeechOutput {
  canSpeak(): boolean {
    return false;
  }

  speak(): Promise<void> {
    return Promise.resolve();
  }

  cancel(): void {
    // Nothing is ever playing.
  }
}
