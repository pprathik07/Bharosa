/**
 * @name hi.ts
 * @functionality Hindi phrase bank (partial stretch goal; missing lines fall back to English).
 * @layer i18n
 * @see D3, D14
 */
import type { PhraseKey } from './keys';

// DRAFT (D3, D14): Hindi is a stretch language. Missing keys fall back to English and the UI shows a badge.
export const HI: Readonly<Partial<Record<PhraseKey, string>>> = {
  low_confidence: 'माफ़ कीजिए, मुझे सुनाई नहीं दिया। कृपया फिर से बोलिए।',
  opt_out_ack: 'ठीक है, मैं अब रुक रही हूँ। धन्यवाद।',
  goodbye: 'धन्यवाद। नमस्ते।',
};
