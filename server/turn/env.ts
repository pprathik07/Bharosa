/**
 * @name env.ts
 * @functionality Reads the turn service's settings from the environment: token, port, default language, calls per day.
 * @layer turnservice
 * @see docs/voice-call.md (Keys), docs/decisions.md D61
 */
import type { Lang } from '../../src/domain/types';
import { LANGS } from '../../src/domain/types';

export const DEFAULT_TURN_PORT = 8787;
/** A short token is as good as none on a shared laptop; refuse it. */
export const MIN_TOKEN_LENGTH = 16;
export const DEFAULT_MAX_CALLS_PER_DAY = 50;

export interface TurnEnv {
  token: string;
  port: number;
  defaultLang: Lang;
  maxCallsPerDay: number;
}

/** Null when the token is missing or too short: the service must not run open. */
export function turnEnv(env: Readonly<Record<string, string | undefined>>): TurnEnv | null {
  const token = (env.TURN_TOKEN ?? '').trim();
  if (token.length < MIN_TOKEN_LENGTH) return null;
  const port = Number(env.TURN_PORT ?? DEFAULT_TURN_PORT);
  const lang = LANGS.find((l) => l === env.CALL_DEFAULT_LANG) ?? 'te';
  const cap = Number(env.MAX_CALLS_PER_DAY ?? DEFAULT_MAX_CALLS_PER_DAY);
  return {
    token,
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : DEFAULT_TURN_PORT,
    defaultLang: lang,
    maxCallsPerDay: Number.isInteger(cap) && cap >= 0 ? cap : DEFAULT_MAX_CALLS_PER_DAY,
  };
}
