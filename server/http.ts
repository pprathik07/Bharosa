/**
 * @name http.ts
 * @functionality Small request/response helpers shared by the optional dev-server routes.
 * @layer server (optional, key-gated)
 * @see docs/decisions.md D36, D39
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { LANGS } from '../src/domain/types';
import type { Lang } from '../src/domain/types';

export const MAX_TEXT = 1000;

export function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  let raw = '';
  for await (const chunk of req) raw += String(chunk);
  return JSON.parse(raw);
}

function isLang(value: unknown): value is Lang {
  return LANGS.some((lang) => lang === value);
}

/** Every route takes `{ text, lang }`; anything else is a bad request. */
export async function readTextRequest(req: IncomingMessage, maxText: number = MAX_TEXT): Promise<{ text: string; lang: Lang } | null> {
  const body = await readJson(req).catch(() => null);
  if (typeof body !== 'object' || body === null || !('text' in body) || !('lang' in body)) return null;
  const { text, lang } = body;
  if (typeof text !== 'string' || text.trim() === '' || text.length > maxText || !isLang(lang)) return null;
  return { text, lang };
}
