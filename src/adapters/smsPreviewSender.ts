/**
 * @name smsPreviewSender.ts
 * @functionality Holds the SMS preview for display; cannot send.
 * @layer adapters
 * @see D11
 */
import type { SmsPreview } from '../domain/outputs';
import type { SmsSender } from '../ports/smsSender';

/** Holds the preview for display. It has no provider and cannot send (D11). */
export class SmsPreviewSender implements SmsSender {
  private latest: SmsPreview | null = null;

  prepare(preview: SmsPreview): void {
    this.latest = preview;
  }

  prepared(): SmsPreview | null {
    return this.latest;
  }
}
