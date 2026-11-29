/**
 * @name cloudSpeech.test.ts
 * @functionality Spoken replies: device voice first, server clip only when there is none, any failure leaves text; the server route caches and backs off.
 * @layer tests
 * @see docs/decisions.md D39
 */
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it } from 'vitest';
import { pcmToWav } from '../../server/geminiSpeech';
import type { SpeakFn } from '../../server/speechRoute';
import { speechHandler } from '../../server/speechRoute';
import type { ClipPlayer } from '../../src/adapters/cloudSpeechOutput';
import { CloudSpeechOutput } from '../../src/adapters/cloudSpeechOutput';
import { oneUtterancePerLanguage } from '../../src/app/hooks/sessionPorts';
import type { SpokenLine } from '../../src/domain/outputs';
import type { Lang } from '../../src/domain/types';
import type { SpeechOutput } from '../../src/ports/speechOutput';

const line = (lang: Lang, text = 'x'): SpokenLine => ({ key: 'greeting', lang, text, params: {}, fallbackLanguageUsed: false });

class FakeLocal implements SpeechOutput {
  spoken: string[] = [];
  constructor(private readonly voices: readonly Lang[]) {}
  canSpeak(lang: Lang): boolean {
    return this.voices.includes(lang);
  }
  speak(l: SpokenLine): Promise<void> {
    this.spoken.push(`${l.lang}:${l.text}`);
    return Promise.resolve();
  }
  cancel(): void {}
}

class FakePlayer implements ClipPlayer {
  played = 0;
  stopped = 0;
  play(): Promise<void> {
    this.played += 1;
    return Promise.resolve();
  }
  stop(): void {
    this.stopped += 1;
  }
}

const wavResponse = (): Response => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/wav' } });

describe('CloudSpeechOutput', () => {
  it('uses the device voice when it has one, even with the server on (Hindi in Chrome)', async () => {
    const local = new FakeLocal(['hi', 'en']);
    const player = new FakePlayer();
    let fetched = 0;
    const out = new CloudSpeechOutput(local, player, () => {
      fetched += 1;
      return Promise.resolve(wavResponse());
    });
    out.enable(true);
    await out.speak(line('hi', 'नमस्ते'));
    expect(local.spoken).toEqual(['hi:नमस्ते']);
    expect([fetched, player.played]).toEqual([0, 0]);
  });

  it('plays a server clip only for a language with no device voice (Telugu in Chrome)', async () => {
    const local = new FakeLocal(['en']);
    const player = new FakePlayer();
    const out = new CloudSpeechOutput(local, player, () => Promise.resolve(wavResponse()));
    expect(out.canSpeak('te')).toBe(false);
    out.enable(true);
    expect(out.canSpeak('te')).toBe(true);
    await out.speak(line('te'));
    expect(player.played).toBe(1);
    expect(local.spoken).toEqual([]);
  });

  it('a rate limit, an error or a non-audio reply leaves the reply as text, silently', async () => {
    for (const reply of [() => Promise.resolve(new Response('{}', { status: 429 })), () => Promise.reject(new Error('down')), () => Promise.resolve(new Response('<html>'))]) {
      const player = new FakePlayer();
      const out = new CloudSpeechOutput(new FakeLocal([]), player, reply);
      out.enable(true);
      await out.speak(line('te'));
      expect(player.played).toBe(0);
    }
  });

  it('with no server, Telugu with no device voice is text only, and cancel stops both', async () => {
    const local = new FakeLocal([]);
    const player = new FakePlayer();
    const out = new CloudSpeechOutput(local, player, () => Promise.resolve(wavResponse()));
    await out.speak(line('te'));
    expect(player.played).toBe(0);
    out.cancel();
    expect(player.stopped).toBe(1);
  });
});

describe('one utterance per turn', () => {
  it('joins consecutive lines in the same language, and splits on a language change', () => {
    const joined = oneUtterancePerLanguage([line('te', 'a'), line('te', 'b'), line('en', 'c'), line('te', 'd')]);
    expect(joined.map((l) => `${l.lang}:${l.text}`)).toEqual(['te:a b', 'en:c', 'te:d']);
    expect(oneUtterancePerLanguage([])).toEqual([]);
  });
});

function request(body: unknown): IncomingMessage {
  return Readable.from([JSON.stringify(body)]) as unknown as IncomingMessage;
}

interface Captured {
  status: number;
  type: string;
}

function response(): { res: ServerResponse; out: Captured } {
  const out: Captured = { status: 0, type: '' };
  const res = {
    set statusCode(code: number) {
      out.status = code;
    },
    setHeader(_name: string, value: string) {
      out.type = value;
    },
    end() {},
  } as unknown as ServerResponse;
  return { res, out };
}

describe('POST /api/tts', () => {
  it('caches clips, backs off for a while after a rate limit, and rejects bad requests', async () => {
    let calls = 0;
    let limited = false;
    let clock = 0;
    const speak: SpeakFn = () => {
      calls += 1;
      return Promise.resolve(limited ? { kind: 'rate_limited' } : { kind: 'audio', wav: new Uint8Array([1]) });
    };
    const handle = speechHandler('k', speak, () => clock);
    const call = async (body: unknown): Promise<Captured> => {
      const { res, out } = response();
      await handle(request(body), res);
      return out;
    };

    expect(await call({ text: 'మీ వయసు ఎంత?', lang: 'te' })).toEqual({ status: 200, type: 'audio/wav' });
    expect(await call({ text: 'మీ వయసు ఎంత?', lang: 'te' })).toEqual({ status: 200, type: 'audio/wav' });
    expect(calls).toBe(1);

    limited = true;
    expect((await call({ text: 'new line', lang: 'te' })).status).toBe(429);
    expect((await call({ text: 'another', lang: 'te' })).status).toBe(429);
    expect(calls).toBe(2);
    clock = 60000;
    limited = false;
    expect((await call({ text: 'another', lang: 'te' })).status).toBe(200);

    expect((await call({ text: '', lang: 'te' })).status).toBe(400);
    expect((await call({ text: 'x', lang: 'fr' })).status).toBe(400);
  });

  it('wraps raw PCM in a valid WAV header', () => {
    const wav = pcmToWav(new Uint8Array(4), 24000);
    const view = new DataView(wav.buffer);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe('WAVE');
    expect(view.getUint32(24, true)).toBe(24000);
    expect(view.getUint32(40, true)).toBe(4);
    expect(wav.length).toBe(48);
  });
});
