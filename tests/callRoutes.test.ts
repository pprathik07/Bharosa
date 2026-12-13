/**
 * @name callRoutes.test.ts
 * @functionality The call page's server side: CALL_ENABLED gating, the status check, and a correctly signed short-lived LiveKit token.
 * @layer tests
 * @see docs/voice-call.md, docs/decisions.md D61
 */
import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { callConfig, callStatus } from '../server/callRoutes';
import { mintToken, newCallGrant, TOKEN_TTL_SECONDS } from '../server/livekitToken';

const KEYS = { LIVEKIT_URL: 'wss://example.livekit.cloud', LIVEKIT_API_KEY: 'APIkey123', LIVEKIT_API_SECRET: 'not-a-real-secret'.repeat(2) };
const up = (): Promise<Response> => Promise.resolve(new Response('{"ok":true}', { status: 200 }));
const down = (): Promise<Response> => Promise.reject(new Error('connection refused'));

describe('call gating', () => {
  it('is off by default, even with keys', () => {
    expect(callConfig(KEYS).enabled).toBe(false);
    expect(callConfig({ ...KEYS, CALL_ENABLED: 'TRUE' }).enabled).toBe(true);
  });

  it('needs all three LiveKit values', () => {
    expect(callConfig({ ...KEYS, LIVEKIT_API_SECRET: ' ' }).keys).toBeNull();
    expect(callConfig(KEYS).keys).toEqual({ url: KEYS.LIVEKIT_URL, apiKey: KEYS.LIVEKIT_API_KEY, apiSecret: KEYS.LIVEKIT_API_SECRET });
  });

  it('is ready only when enabled, keyed and the turn service answers', async () => {
    const on = callConfig({ ...KEYS, CALL_ENABLED: 'true', TURN_PORT: '9999' });
    expect(on.turnHealthUrl).toBe('http://127.0.0.1:9999/health');
    expect(await callStatus(on, up)).toEqual({ enabled: true, livekitKeys: true, turnService: true, ready: true, blocker: null, agentWaitSeconds: 15 });
    expect((await callStatus(on, down)).ready).toBe(false);
    expect((await callStatus(callConfig(KEYS), up)).ready).toBe(false);
    expect((await callStatus(callConfig({ CALL_ENABLED: 'true' }), up)).ready).toBe(false);
  });
});

describe('LiveKit token', () => {
  const keys = { url: KEYS.LIVEKIT_URL, apiKey: KEYS.LIVEKIT_API_KEY, apiSecret: KEYS.LIVEKIT_API_SECRET };

  it('is an HS256 JWT signed with the secret, for one room, expiring in 10 minutes', () => {
    const token = mintToken(keys, 'bharosa-room', 'caller-1', 1000);
    const [header = '', payload = '', signature = ''] = token.split('.');
    expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toEqual({ alg: 'HS256', typ: 'JWT' });
    expect(createHmac('sha256', keys.apiSecret).update(`${header}.${payload}`).digest('base64url')).toBe(signature);
    expect(JSON.parse(Buffer.from(payload, 'base64url').toString())).toEqual({
      iss: keys.apiKey,
      sub: 'caller-1',
      nbf: 1000,
      exp: 1000 + TOKEN_TTL_SECONDS,
      video: { room: 'bharosa-room', roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true },
    });
  });

  it('never carries the secret, and every call gets its own room', () => {
    const a = newCallGrant(keys, 0, 'hi');
    const b = newCallGrant(keys, 0, 'te');
    expect(a.room).not.toBe(b.room);
    expect(a.room).toMatch(/^bharosa-[0-9a-f]{12}$/);
    const claims = Buffer.from(a.token.split('.')[1] ?? '', 'base64url').toString();
    expect(claims).not.toContain(keys.apiSecret);
    expect(JSON.parse(claims)).toMatchObject({ metadata: JSON.stringify({ lang: 'hi' }) });
  });
});
