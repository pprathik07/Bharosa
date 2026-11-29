/**
 * @name speechRoute.ts
 * @functionality POST /api/tts: one turn's reply text in, a WAV clip out; cached, and quiet for a while after a rate limit.
 * @layer server (optional, key-gated)
 * @see docs/decisions.md D39
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readTextRequest, send } from './http';
import type { SpeechResult } from './geminiSpeech';
import { ClipCache, speakWithGemini } from './geminiSpeech';

export const SPEECH_PATH = '/api/tts';
const SPEECH_TIMEOUT_MS = 15000;
const COOLDOWN_MS = 20000;
const MAX_SPEECH_TEXT = 1500;

export type SpeakFn = (text: string, apiKey: string, signal: AbortSignal) => Promise<SpeechResult>;

/** The reply text is the app's own phrase bank output; it is never logged (AGENTS.md rule 9). */
export type RouteHandler = (req: IncomingMessage, res: ServerResponse) => Promise<void>;

export function speechHandler(apiKey: string, speak: SpeakFn = speakWithGemini, now: () => number = Date.now): RouteHandler {
  const cache = new ClipCache();
  let quietUntil = 0;
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const request = await readTextRequest(req, MAX_SPEECH_TEXT);
    if (request === null) { send(res, 400, { error: 'bad_request' }); return; }
    const key = `${request.lang}\n${request.text}`;
    const cached = cache.get(key);
    if (cached !== undefined) { sendWav(res, cached); return; }
    // After a 429, answer at once so the browser falls back instead of waiting on a call that will fail.
    if (now() < quietUntil) { send(res, 429, { error: 'rate_limited' }); return; }
    const result = await speak(request.text, apiKey, AbortSignal.timeout(SPEECH_TIMEOUT_MS)).catch((): SpeechResult => ({ kind: 'failed' }));
    console.info(`[tts] ${request.lang} ${result.kind}`);
    if (result.kind === 'rate_limited') quietUntil = now() + COOLDOWN_MS;
    if (result.kind !== 'audio') { send(res, result.kind === 'rate_limited' ? 429 : 502, { error: result.kind }); return; }
    cache.set(key, result.wav);
    sendWav(res, result.wav);
  };
}

function sendWav(res: ServerResponse, wav: Uint8Array): void {
  res.statusCode = 200;
  res.setHeader('content-type', 'audio/wav');
  res.end(Buffer.from(wav));
}
