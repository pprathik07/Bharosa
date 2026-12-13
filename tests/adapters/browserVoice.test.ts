/**
 * @name browserVoice.test.ts
 * @functionality The browser voice prefers a natural voice, speaks at 0.9, leaves 300 ms between lines (D90) and stretches its stuck-voice timeout with the pace (D122), with a fake speechSynthesis.
 * @layer test
 * @see src/adapters/webSpeechOutput.ts, docs/decisions.md D90, D122
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SpokenLine } from '../../src/domain/outputs';
import { BROWSER_SPEECH_RATE, BROWSER_SPEECH_RATE_SLOW, LINE_GAP_MS, WebSpeechOutput } from '../../src/adapters/webSpeechOutput';

interface Voice {
  lang: string;
  name: string;
}
class FakeUtterance {
  lang = '';
  voice: Voice | null = null;
  rate = 1;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly text: string) {}
}

function fakeSynthesis(voices: Voice[]): { spoken: FakeUtterance[]; api: object } {
  const spoken: FakeUtterance[] = [];
  return { spoken, api: { getVoices: () => voices, speak: (u: FakeUtterance) => spoken.push(u), cancel: () => undefined } };
}

const line = (text: string): SpokenLine => ({ key: 'greeting', text, lang: 'en', params: {}, fallbackLanguageUsed: false });

afterEach(() => {
  vi.useRealTimers();
});

describe('browser voice (D90)', () => {
  it('prefers a Google, Natural or Online voice for her language, else the first one', () => {
    const s = fakeSynthesis([{ lang: 'en-US', name: 'Microsoft David' }, { lang: 'hi-IN', name: 'Google हिन्दी' }, { lang: 'en-IN', name: 'Microsoft Neerja Online (Natural)' }]);
    void new WebSpeechOutput({ speechSynthesis: s.api, SpeechSynthesisUtterance: FakeUtterance }).speak(line('Hello'));
    expect(s.spoken[0]?.voice?.name).toBe('Microsoft Neerja Online (Natural)');
    const plain = fakeSynthesis([{ lang: 'en-US', name: 'Microsoft David' }, { lang: 'en-GB', name: 'Microsoft Hazel' }]);
    void new WebSpeechOutput({ speechSynthesis: plain.api, SpeechSynthesisUtterance: FakeUtterance }).speak(line('Hello'));
    expect(plain.spoken[0]?.voice?.name).toBe('Microsoft David');
  });

  it('speaks a little slower than the default', () => {
    expect(BROWSER_SPEECH_RATE).toBe(0.9);
    const s = fakeSynthesis([{ lang: 'en-US', name: 'Google US English' }]);
    void new WebSpeechOutput({ speechSynthesis: s.api, SpeechSynthesisUtterance: FakeUtterance }).speak(line('Hello'));
    expect(s.spoken[0]?.rate).toBe(0.9);
  });

  it('Set the voice can choose Slow (0.75) without changing the default (D111)', () => {
    expect(BROWSER_SPEECH_RATE_SLOW).toBe(0.75);
    const s = fakeSynthesis([{ lang: 'en-US', name: 'Google US English' }]);
    const voice = new WebSpeechOutput({ speechSynthesis: s.api, SpeechSynthesisUtterance: FakeUtterance });
    voice.setRate(BROWSER_SPEECH_RATE_SLOW);
    void voice.speak(line('Hello'));
    expect(s.spoken[0]?.rate).toBe(0.75);
  });

  it('a line is finished only 300 ms after the voice stops, so lines never run together', async () => {
    vi.useFakeTimers();
    expect(LINE_GAP_MS).toBe(300);
    const s = fakeSynthesis([{ lang: 'en-US', name: 'Google US English' }]);
    let done = false;
    const speaking = new WebSpeechOutput({ speechSynthesis: s.api, SpeechSynthesisUtterance: FakeUtterance }).speak(line('Hello')).then(() => {
      done = true;
    });
    s.spoken[0]?.onend?.();
    await vi.advanceTimersByTimeAsync(299);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await speaking;
    expect(done).toBe(true);
  });

  it('the stuck-voice timeout stretches with a slower pace, so it never ends a line still being spoken (D122)', async () => {
    vi.useFakeTimers();
    const s = fakeSynthesis([{ lang: 'en-US', name: 'Google US English' }]);
    // 10 ms a character: 100 characters take 1000 ms at the engine's own pace, 2000 ms at half pace.
    const voice = new WebSpeechOutput({ speechSynthesis: s.api, SpeechSynthesisUtterance: FakeUtterance }, 10);
    voice.setRate(0.5);
    let done = false;
    const speaking = voice.speak(line('x'.repeat(100))).then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(1500 + 1000 + LINE_GAP_MS);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    await speaking;
    expect(done).toBe(true);
  });
});
