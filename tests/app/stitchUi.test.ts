/**
 * @name stitchUi.test.ts
 * @functionality Full Stitch UI helpers: browser voice pace rates, and orb thinking labels use the new phrase keys (D111).
 * @layer test
 * @see docs/decisions.md D111
 */
import { describe, expect, it } from 'vitest';
import { paceRate } from '../../src/app/components/VoiceSettings';
import { browserOrb } from '../../src/app/components/orbState';
import { BROWSER_SPEECH_RATE, BROWSER_SPEECH_RATE_SLOW } from '../../src/adapters/webSpeechOutput';

describe('Set the voice pace (D111)', () => {
  it('maps Slow and Normal to the browser rates', () => {
    expect(paceRate('slow')).toBe(BROWSER_SPEECH_RATE_SLOW);
    expect(paceRate('normal')).toBe(BROWSER_SPEECH_RATE);
  });
});

describe('orb thinking words (D111)', () => {
  it('names thinking with ui_thinking, not the agent name', () => {
    expect(
      browserOrb({ stateName: 'CONFIRM_FACT', listening: false, speaking: false, thinking: true, micUsable: true }).labelKey,
    ).toBe('ui_thinking');
  });
});
