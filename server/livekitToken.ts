/**
 * @name livekitToken.ts
 * @functionality Mints a short-lived LiveKit room token (HS256 JWT with a `video` grant) with node:crypto; no server SDK.
 * @layer server (optional, key-gated)
 * @see docs/voice-call.md (Token route), docs/decisions.md D46, D61
 */
import { createHmac, randomBytes } from 'node:crypto';
import type { Lang } from '../src/domain/types';

/** Long enough for one call (the agent's cap is 6 minutes), short enough that a leaked token soon dies. */
export const TOKEN_TTL_SECONDS = 10 * 60;

export interface LiveKitKeys {
  url: string;
  apiKey: string;
  apiSecret: string;
}

export interface CallGrant {
  room: string;
  identity: string;
  token: string;
}

const base64url = (data: string | Buffer): string => Buffer.from(data).toString('base64url');

/** Only what her browser needs: join this one room, talk, listen, and receive the view. */
export function mintToken(keys: LiveKitKeys, room: string, identity: string, nowSeconds: number, metadata = ''): string {
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const claims = {
    iss: keys.apiKey,
    sub: identity,
    nbf: nowSeconds,
    exp: nowSeconds + TOKEN_TTL_SECONDS,
    video: { room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true },
    // The agent reads her starting language from here; nothing about her is in it.
    ...(metadata === '' ? {} : { metadata }),
  };
  const payload = base64url(JSON.stringify(claims));
  const signature = createHmac('sha256', keys.apiSecret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${signature}`;
}

/** A fresh room per call, so no two calls ever share a session in the turn service. */
export function newCallGrant(keys: LiveKitKeys, nowSeconds: number, lang: Lang): CallGrant {
  const room = `bharosa-${randomBytes(6).toString('hex')}`;
  const identity = `caller-${randomBytes(4).toString('hex')}`;
  return { room, identity, token: mintToken(keys, room, identity, nowSeconds, JSON.stringify({ lang })) };
}
