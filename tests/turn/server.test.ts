/**
 * @name server.test.ts
 * @functionality The turn service over real HTTP on loopback: token, bad bodies, size limit, health, and what gets logged.
 * @layer tests
 * @see docs/voice-call.md (`/turn` contract), docs/decisions.md D61
 */
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EMPTY_MANIFEST } from '../../src/conversation/clips';
import { callContext } from '../../server/turn/context';
import { turnEnv } from '../../server/turn/env';
import { createTurnServer } from '../../server/turn/server';
import { DailyCallCount, SessionStore } from '../../server/turn/sessions';

const TOKEN = 'test-'.repeat(4);
const turnLog: string[] = [];
const server = createTurnServer({
  token: TOKEN,
  now: () => 0,
  deps: { store: new SessionStore(() => 0), daily: new DailyCallCount(() => 0, 100), ctx: callContext(), clips: EMPTY_MANIFEST, defaultLang: 'en', log: () => undefined },
  logTurn: (entry) => turnLog.push(JSON.stringify(entry)),
});
let base = '';

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});
afterAll(() => {
  server.close();
});

function post(body: string, token: string = TOKEN): Promise<Response> {
  return fetch(`${base}/turn`, { method: 'POST', headers: { 'x-turn-token': token, 'content-type': 'application/json' }, body });
}

describe('turn service HTTP', () => {
  it('health answers without a token and says nothing else', async () => {
    const res = await fetch(`${base}/health`);
    expect([res.status, await res.json()]).toEqual([200, { ok: true }]);
  });

  it('a wrong or missing token is 401', async () => {
    expect((await post('{}', 'wrong')).status).toBe(401);
    expect((await fetch(`${base}/turn`, { method: 'POST', body: '{}' })).status).toBe(401);
  });

  it.each([
    ['not JSON', '{'],
    ['unknown event', JSON.stringify({ sessionId: 'r', event: { type: 'DANCE' } })],
    ['bad session id', JSON.stringify({ sessionId: 'a b', event: { type: 'START' } })],
    ['extra field', JSON.stringify({ sessionId: 'r', event: { type: 'START' }, rules: 'mine' })],
    ['text too long', JSON.stringify({ sessionId: 'r', event: { type: 'TRANSCRIPT', text: 'a'.repeat(1001), confidence: null, channel: 'speech' } })],
  ])('%s is 400', async (_name, body) => {
    expect((await post(body)).status).toBe(400);
  });

  it('a body over 16 KB is refused', async () => {
    expect((await post(JSON.stringify({ sessionId: 'r', event: { type: 'START' }, pad: 'x'.repeat(20000) }))).status).toBe(400);
  });

  it('a good START is 200 and the turn log has the event type and timing only', async () => {
    const res = await post(JSON.stringify({ sessionId: 'room-http', lang: 'en', event: { type: 'START' } }));
    expect(res.status).toBe(200);
    expect(turnLog.at(-1)).toBe(JSON.stringify({ turn: 'START', status: 200, ms: 0 }));
  });

  it('any other path is 404', async () => {
    expect((await fetch(`${base}/rules`)).status).toBe(404);
  });
});

describe('turn service settings', () => {
  it('refuses to run without a real token', () => {
    expect(turnEnv({})).toBeNull();
    expect(turnEnv({ TURN_TOKEN: 'short' })).toBeNull();
    expect(turnEnv({ TURN_TOKEN: TOKEN })).toEqual({ token: TOKEN, port: 8787, defaultLang: 'te', maxCallsPerDay: 50 });
    expect(turnEnv({ TURN_TOKEN: TOKEN, TURN_PORT: 'x', CALL_DEFAULT_LANG: 'hi', MAX_CALLS_PER_DAY: '3' })).toEqual({
      token: TOKEN,
      port: 8787,
      defaultLang: 'hi',
      maxCallsPerDay: 3,
    });
  });
});
