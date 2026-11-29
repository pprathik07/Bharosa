/**
 * @name adapters.test.ts
 * @functionality Adapter tests with fake browser speech APIs.
 * @layer tests
 * @see docs/architecture.md §Ports
 */
import { describe, expect, it } from 'vitest';
import { MemoryLogger } from '../../src/adapters/memoryLogger';
import { SimulatedInput } from '../../src/adapters/simulatedInput';
import { SmsPreviewSender } from '../../src/adapters/smsPreviewSender';
import { TextOnlyOutput } from '../../src/adapters/textOnlyOutput';
import { TypedInput } from '../../src/adapters/typedInput';
import type { RecognitionErrorLike, RecognitionEventLike, RecognitionLike } from '../../src/adapters/webSpeechInput';
import { WebSpeechInput } from '../../src/adapters/webSpeechInput';
import { WebSpeechOutput } from '../../src/adapters/webSpeechOutput';
import { phrase } from '../../src/conversation/phrases';
import type { SpeechInputError, Transcript } from '../../src/ports/speechInput';

class FakeRecognition implements RecognitionLike {
  static last: FakeRecognition | null = null;
  lang = '';
  continuous = true;
  interimResults = true;
  maxAlternatives = 5;
  onresult: ((e: RecognitionEventLike) => void) | null = null;
  onerror: ((e: RecognitionErrorLike) => void) | null = null;
  onend: (() => void) | null = null;
  started = false;
  aborted = false;

  constructor() {
    FakeRecognition.last = this;
  }

  start(): void {
    this.started = true;
  }

  abort(): void {
    this.aborted = true;
  }

  hear(text: string, confidence: number, isFinal = true): void {
    this.onresult?.({ results: { length: 1, 0: { isFinal, length: 1, 0: { transcript: text, confidence } } } });
  }
}

function collect(input: { onTranscript: (cb: (t: Transcript) => void) => void; onError: (cb: (e: SpeechInputError) => void) => void }) {
  const transcripts: Transcript[] = [];
  const errors: SpeechInputError[] = [];
  input.onTranscript((t) => transcripts.push(t));
  input.onError((e) => errors.push(e));
  return { transcripts, errors };
}

describe('WebSpeechInput', () => {
  it('is unavailable without the browser API and reports unsupported on start', () => {
    const input = new WebSpeechInput({});
    const { errors } = collect(input);
    expect(input.isAvailable()).toBe(false);
    input.start('te');
    expect(errors).toEqual([{ kind: 'unsupported' }]);
  });

  it('uses the webkit-prefixed API, one utterance per tap, Indian language codes', () => {
    const input = new WebSpeechInput({ webkitSpeechRecognition: FakeRecognition });
    const { transcripts } = collect(input);
    input.start('te');
    const rec = FakeRecognition.last;
    expect(rec).toMatchObject({ lang: 'te-IN', continuous: false, interimResults: true, maxAlternatives: 1, started: true });
    const live: string[] = [];
    input.onInterim((text) => live.push(text));
    rec?.hear('ముప్పై', 0.1, false);
    rec?.hear('ముప్పై ఐదు', 0.82);
    expect(live).toEqual(['ముప్పై']);
    expect(transcripts).toEqual([{ text: 'ముప్పై ఐదు', confidence: 0.82, lang: 'te', channel: 'speech' }]);
  });

  it('maps recognition errors and ignores its own abort', () => {
    const input = new WebSpeechInput({ SpeechRecognition: FakeRecognition });
    const { errors } = collect(input);
    input.start('en');
    const rec = FakeRecognition.last;
    rec?.onerror?.({ error: 'no-speech' });
    rec?.onerror?.({ error: 'not-allowed' });
    rec?.onerror?.({ error: 'aborted' });
    rec?.onerror?.({ error: 'network' });
    expect(errors.map((e) => e.kind)).toEqual(['no_speech', 'not_allowed', 'network']);
    input.stop();
    expect(rec?.aborted).toBe(true);
  });
});

describe('WebSpeechOutput', () => {
  class FakeUtterance {
    lang = '';
    voice: { lang: string } | null = null;
    onend: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(readonly text: string) {}
  }

  function synthesis(voices: { lang: string }[]) {
    const spoken: string[] = [];
    return {
      spoken,
      api: {
        getVoices: () => voices,
        speak: (u: FakeUtterance) => {
          spoken.push(u.text);
          u.onend?.();
        },
        cancel: () => undefined,
      },
    };
  }

  it('speaks with the first voice for the language', async () => {
    const s = synthesis([{ lang: 'en-US' }, { lang: 'te-IN' }]);
    const out = new WebSpeechOutput({ speechSynthesis: s.api, SpeechSynthesisUtterance: FakeUtterance });
    expect(out.canSpeak('te')).toBe(true);
    await out.speak(phrase('goodbye', 'te'));
    expect(s.spoken).toHaveLength(1);
  });

  it('stays silent, without blocking, when no voice exists for the language', async () => {
    const s = synthesis([{ lang: 'en-US' }]);
    const out = new WebSpeechOutput({ speechSynthesis: s.api, SpeechSynthesisUtterance: FakeUtterance });
    expect(out.canSpeak('te')).toBe(false);
    await out.speak(phrase('goodbye', 'te'));
    expect(s.spoken).toEqual([]);
  });

  it('does not hang when the engine never reports the end of speech', async () => {
    const api = { getVoices: () => [{ lang: 'en-IN' }], speak: () => undefined, cancel: () => undefined };
    const out = new WebSpeechOutput({ speechSynthesis: api, SpeechSynthesisUtterance: FakeUtterance }, 0);
    await expect(out.speak(phrase('goodbye', 'en'))).resolves.toBeUndefined();
  }, 3000);

  it('is silent without the browser API', async () => {
    const out = new WebSpeechOutput({});
    expect(out.canSpeak('en')).toBe(false);
    await expect(out.speak(phrase('goodbye', 'en'))).resolves.toBeUndefined();
  });
});

describe('simple adapters', () => {
  it('TypedInput emits typed transcripts with no confidence and ignores blank input', () => {
    const input = new TypedInput();
    const { transcripts } = collect(input);
    input.start('en');
    input.submit('   ');
    input.submit(' 35 ');
    expect(transcripts).toEqual([{ text: '35', confidence: null, lang: 'en', channel: 'typed' }]);
  });

  it('SimulatedInput defaults to confidence 0.9 on the speech channel', () => {
    const input = new SimulatedInput();
    const { transcripts } = collect(input);
    input.start('te');
    input.say('stop');
    expect(transcripts).toEqual([{ text: 'stop', confidence: 0.9, lang: 'te', channel: 'speech' }]);
  });

  it('TextOnlyOutput never speaks', async () => {
    const out = new TextOnlyOutput();
    expect(out.canSpeak()).toBe(false);
    await expect(out.speak()).resolves.toBeUndefined();
  });

  it('SmsPreviewSender only holds the preview', () => {
    const sender = new SmsPreviewSender();
    expect(sender.prepared()).toBeNull();
    const preview = { lang: 'en', text: 'x', charCount: 1, encoding: 'GSM-7', segments: 1, sent: false } as const;
    sender.prepare(preview);
    expect(sender.prepared()).toBe(preview);
  });

  it('MemoryLogger keeps events in order', () => {
    const logger = new MemoryLogger();
    logger.log({ type: 'opt_out' });
    logger.log({ type: 'helpline_offered' });
    expect(logger.events()).toEqual([{ type: 'opt_out' }, { type: 'helpline_offered' }]);
  });
});
