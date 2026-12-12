/**
 * @name server.ts
 * @functionality The turn service's HTTP layer: token check, size limit, zod on the way in and out, LogEvent-only logging.
 * @layer turnservice
 * @see docs/voice-call.md (`/turn` contract), docs/decisions.md D46, D61, AGENTS.md rule 9
 */
import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { createServer } from 'node:http';
import { TurnRequestSchema, TurnResponseSchema } from '../../src/conversation/callContract';
import type { TurnDeps } from './engine';
import { handleTurn } from './engine';

export const TURN_PATH = '/turn';
export const HEALTH_PATH = '/health';
const MAX_BODY_BYTES = 16 * 1024;

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
}

function tokenMatches(given: string | string[] | undefined, expected: string): boolean {
  if (typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Reads at most MAX_BODY_BYTES; a bigger body is refused, never truncated. */
async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    size += buffer.length;
    if (size > MAX_BODY_BYTES) throw new Error('body too large');
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export interface TurnServerOptions {
  token: string;
  deps: TurnDeps;
  /** Prints one JSON line per turn: the event type and how long it took, never text or values (N8). */
  logTurn: (entry: { turn: string; status: number; ms: number }) => void;
  now: () => number;
}

async function handle(req: IncomingMessage, res: ServerResponse, options: TurnServerOptions): Promise<void> {
  const path = (req.url ?? '').split('?')[0];
  if (path === HEALTH_PATH && req.method === 'GET') {
    send(res, 200, { ok: true });
    return;
  }
  if (path !== TURN_PATH || req.method !== 'POST') {
    send(res, 404, { error: 'not_found' });
    return;
  }
  if (!tokenMatches(req.headers['x-turn-token'], options.token)) {
    send(res, 401, { error: 'unauthorized' });
    return;
  }
  const started = options.now();
  const parsed = TurnRequestSchema.safeParse(await readBody(req).catch(() => null));
  if (!parsed.success) {
    send(res, 400, { error: 'bad_request' });
    return;
  }
  const outcome = handleTurn(parsed.data, options.deps);
  // The reply is checked too: a contract break is a bug, so the agent gets a clean 500, not bad data.
  if (outcome.status === 200 && !TurnResponseSchema.safeParse(outcome.body).success) {
    send(res, 500, { error: 'bad_response' });
    options.logTurn({ turn: parsed.data.event.type, status: 500, ms: options.now() - started });
    return;
  }
  send(res, outcome.status, outcome.body);
  options.logTurn({ turn: parsed.data.event.type, status: outcome.status, ms: options.now() - started });
}

export function createTurnServer(options: TurnServerOptions): Server {
  return createServer((req, res) => {
    handle(req, res, options).catch(() => {
      // Nothing about the request is logged: it may hold her words.
      if (!res.headersSent) send(res, 500, { error: 'internal' });
    });
  });
}
