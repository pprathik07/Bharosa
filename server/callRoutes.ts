/**
 * @name callRoutes.ts
 * @functionality Dev-server routes for the call page: `/api/call/status` (is a call possible here) and `/api/livekit/token` (a room token).
 * @layer server (optional, key-gated)
 * @see docs/voice-call.md, docs/decisions.md D46, D61
 */
import type { ServerResponse } from 'node:http';
import { LANGS } from '../src/domain/types';
import { send } from './http';
import type { LiveKitKeys } from './livekitToken';
import { newCallGrant } from './livekitToken';

export const CALL_STATUS_PATH = '/api/call/status';
export const TOKEN_PATH = '/api/livekit/token';
const TURN_HEALTH_TIMEOUT_MS = 1000;
/** How long the page waits for Bharosa to join the room before it says so (D83). */
export const DEFAULT_AGENT_WAIT_SECONDS = 15;

export interface CallConfig {
  enabled: boolean;
  keys: LiveKitKeys | null;
  turnHealthUrl: string;
  agentWaitSeconds: number;
}

/** What stops the call, so the page can say it plainly (D83); null when the call is ready. */
export type CallBlocker = 'keys' | 'turn' | null;

export interface CallStatus {
  enabled: boolean;
  livekitKeys: boolean;
  turnService: boolean;
  ready: boolean;
  blocker: CallBlocker;
  agentWaitSeconds: number;
}

const filled = (value: string | undefined): value is string => value !== undefined && value.trim() !== '';

/** The call is off unless CALL_ENABLED=true; the keys stay on the server, only the room URL and token go out. */
export function callConfig(env: Readonly<Record<string, string | undefined>>): CallConfig {
  const { LIVEKIT_URL: url, LIVEKIT_API_KEY: apiKey, LIVEKIT_API_SECRET: apiSecret } = env;
  const keys = filled(url) && filled(apiKey) && filled(apiSecret) ? { url: url.trim(), apiKey: apiKey.trim(), apiSecret: apiSecret.trim() } : null;
  const port = filled(env.TURN_PORT) ? env.TURN_PORT.trim() : '8787';
  return { enabled: env.CALL_ENABLED?.trim().toLowerCase() === 'true', keys, turnHealthUrl: `http://127.0.0.1:${port}/health`, agentWaitSeconds: waitSeconds(env.CALL_AGENT_WAIT_SECONDS) };
}

function waitSeconds(value: string | undefined): number {
  const seconds = Number(value?.trim());
  return Number.isInteger(seconds) && seconds > 0 ? seconds : DEFAULT_AGENT_WAIT_SECONDS;
}

type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

async function turnServiceUp(url: string, fetchFn: FetchFn): Promise<boolean> {
  try {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(TURN_HEALTH_TIMEOUT_MS) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function callStatus(config: CallConfig, fetchFn: FetchFn = fetch): Promise<CallStatus> {
  const turnService = await turnServiceUp(config.turnHealthUrl, fetchFn);
  const livekitKeys = config.keys !== null;
  const blocker: CallBlocker = !config.enabled || !livekitKeys ? 'keys' : turnService ? null : 'turn';
  return { enabled: config.enabled, livekitKeys, turnService, ready: blocker === null, blocker, agentWaitSeconds: config.agentWaitSeconds };
}

export async function handleCallStatus(res: ServerResponse, config: CallConfig): Promise<void> {
  send(res, 200, await callStatus(config));
}

/** No token unless the call is switched on and the keys exist: the page then shows "Call needs keys". */
export function handleToken(res: ServerResponse, config: CallConfig, nowSeconds: number, requestUrl: string): void {
  if (!config.enabled || config.keys === null) {
    send(res, 503, { error: 'call_disabled' });
    return;
  }
  const asked = new URL(requestUrl, 'http://localhost').searchParams.get('lang');
  const grant = newCallGrant(config.keys, nowSeconds, LANGS.find((l) => l === asked) ?? 'te');
  res.setHeader('cache-control', 'no-store');
  send(res, 200, { url: config.keys.url, room: grant.room, identity: grant.identity, token: grant.token });
}
