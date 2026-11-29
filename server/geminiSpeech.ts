/**
 * @name geminiSpeech.ts
 * @functionality Optional spoken replies through Gemini text-to-speech, for languages the browser has no voice for (Telugu in Chrome).
 * @layer server (optional, key-gated)
 * @see docs/decisions.md D39
 */
import type { FetchFn } from './extractSchema';
import { isRecord } from './extractSchema';

export const GEMINI_TTS_MODEL = 'gemini-3.8-flash-lite-tts';
export const GEMINI_TTS_VOICE = 'Kore';
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const PCM_RATE = /rate=(\d+)/;

export type SpeechResult = { kind: 'audio'; wav: Uint8Array } | { kind: 'rate_limited' } | { kind: 'failed' };

/** Older TTS models return raw 16-bit mono PCM; a 44-byte WAV header makes it playable by an <audio> element. */
export function pcmToWav(pcm: Uint8Array, sampleRate: number): Uint8Array {
  const header = new DataView(new ArrayBuffer(44));
  const ascii = (offset: number, text: string): void => {
    for (let i = 0; i < text.length; i += 1) header.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  header.setUint32(4, 36 + pcm.length, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, sampleRate, true);
  header.setUint32(28, sampleRate * 2, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  ascii(36, 'data');
  header.setUint32(40, pcm.length, true);
  const wav = new Uint8Array(44 + pcm.length);
  wav.set(new Uint8Array(header.buffer), 0);
  wav.set(pcm, 44);
  return wav;
}

function audioPart(body: unknown): { mimeType: string; data: string } | null {
  if (!isRecord(body) || !Array.isArray(body.candidates)) return null;
  const candidate: unknown = body.candidates[0];
  if (!isRecord(candidate) || !isRecord(candidate.content) || !Array.isArray(candidate.content.parts)) return null;
  for (const part of candidate.content.parts as unknown[]) {
    if (isRecord(part) && isRecord(part.inlineData)) {
      const { mimeType, data } = part.inlineData;
      if (typeof mimeType === 'string' && typeof data === 'string') return { mimeType, data };
    }
  }
  return null;
}

export async function speakWithGemini(text: string, apiKey: string, signal: AbortSignal, fetchFn: FetchFn = fetch): Promise<SpeechResult> {
  const response = await fetchFn(`${API_BASE}/${GEMINI_TTS_MODEL}:generateContent`, {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      contents: [{ parts: [{ text }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: GEMINI_TTS_VOICE } } } },
    }),
  });
  if (response.status === 429) return { kind: 'rate_limited' };
  if (!response.ok) return { kind: 'failed' };
  const part = audioPart(await response.json());
  if (part === null) return { kind: 'failed' };
  const bytes = new Uint8Array(Buffer.from(part.data, 'base64'));
  if (part.mimeType.includes('wav')) return { kind: 'audio', wav: bytes };
  const rate = PCM_RATE.exec(part.mimeType)?.[1];
  return rate === undefined ? { kind: 'failed' } : { kind: 'audio', wav: pcmToWav(bytes, Number(rate)) };
}

/** Keeps recent clips so a repeated question costs no request; memory only, cleared when the dev server stops. */
export class ClipCache {
  private readonly clips = new Map<string, Uint8Array>();

  constructor(private readonly limit = 200) {}

  get(key: string): Uint8Array | undefined {
    return this.clips.get(key);
  }

  set(key: string, wav: Uint8Array): void {
    if (this.clips.size >= this.limit) {
      const oldest = this.clips.keys().next().value;
      if (oldest !== undefined) this.clips.delete(oldest);
    }
    this.clips.set(key, wav);
  }
}
