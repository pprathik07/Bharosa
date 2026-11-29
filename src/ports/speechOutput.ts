/**
 * @name speechOutput.ts
 * @functionality SpeechOutput port: speak a line, or say it cannot.
 * @layer ports (interfaces)
 * @see docs/architecture.md §Ports
 */
import type { SpokenLine } from '../domain/outputs';
import type { Lang } from '../domain/types';

export interface SpeechOutput {
  canSpeak(lang: Lang): boolean;
  speak(line: SpokenLine): Promise<void>;
  cancel(): void;
}
