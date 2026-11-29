/**
 * @name smsSender.ts
 * @functionality SmsSender port: prepare a preview (v1 never sends).
 * @layer ports (interfaces)
 * @see D11
 */
import type { SmsPreview } from '../domain/outputs';

export interface SmsSender {
  prepare(preview: SmsPreview): void;
}
