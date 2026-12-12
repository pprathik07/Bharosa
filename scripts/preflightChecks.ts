/**
 * @name preflightChecks.ts
 * @functionality Pure readiness checks for the live call: which settings are present in server/.env and agent/.env, and which clips are approved. Names only, never values.
 * @layer scripts
 * @see docs/voice-call.md (Before a live call), docs/decisions.md D61
 */
import type { ClipManifest } from '../src/conversation/clips';
import { LANGS } from '../src/domain/types';

export type CheckLevel = 'ok' | 'missing' | 'warn';

export interface Check {
  name: string;
  level: CheckLevel;
  note: string;
}

type Env = Readonly<Record<string, string | undefined>>;

const MIN_TOKEN_LENGTH = 16;
const LIVEKIT_KEYS = ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET'] as const;

const filled = (env: Env, name: string): boolean => (env[name] ?? '').trim() !== '';
const check = (name: string, ok: boolean, note: string, level: CheckLevel = 'missing'): Check => ({ name, level: ok ? 'ok' : level, note: ok ? '' : note });

function present(file: string, env: Env, names: readonly string[]): Check[] {
  return names.map((name) => check(`${file}: ${name}`, filled(env, name), `set ${name} in ${file}`));
}

/** Compares the two files' tokens without ever returning them. */
export function keyChecks(server: Env, agent: Env): Check[] {
  const serverToken = (server.TURN_TOKEN ?? '').trim();
  const agentToken = (agent.TURN_TOKEN ?? '').trim();
  return [
    check('server/.env: CALL_ENABLED', (server.CALL_ENABLED ?? '').trim().toLowerCase() === 'true', 'set CALL_ENABLED=true in server/.env'),
    ...present('server/.env', server, LIVEKIT_KEYS),
    check('server/.env: TURN_TOKEN', serverToken.length >= MIN_TOKEN_LENGTH, `set TURN_TOKEN (${String(MIN_TOKEN_LENGTH)}+ characters) in server/.env`),
    ...present('agent/.env', agent, [...LIVEKIT_KEYS, 'SARVAM_API_KEY', 'CARTESIA_API_KEY']),
    check(
      'agent/.env: CARTESIA_VOICE_TE/_HI/_EN',
      LANGS.some((lang) => filled(agent, `CARTESIA_VOICE_${lang.toUpperCase()}`)),
      'set at least one of your own voice IDs in agent/.env',
    ),
    check('agent/.env: TURN_TOKEN matches server/.env', agentToken !== '' && agentToken === serverToken, 'use the same TURN_TOKEN in both files'),
    liveKitUrlMatch(server, agent),
  ];
}

/** A recorded call keeps her voice in the owner's LiveKit project, so it is always called out (D74). */
export function recordingCheck(agent: Env): Check {
  const on = (agent.RECORD_CALLS ?? '').trim().toLowerCase() === 'true';
  return { name: 'call recording (RECORD_CALLS)', level: on ? 'warn' : 'ok', note: on ? 'on: LiveKit keeps call audio and transcripts; your own test calls only until the disclosure says so' : '' };
}

/** Two empty URLs are equal but prove nothing, so an empty one is missing, never a green. */
function liveKitUrlMatch(server: Env, agent: Env): Check {
  const name = 'LIVEKIT_URL is the same in both files';
  if (!filled(server, 'LIVEKIT_URL') || !filled(agent, 'LIVEKIT_URL')) {
    return { name, level: 'missing', note: 'set LIVEKIT_URL in both server/.env and agent/.env' };
  }
  const same = (server.LIVEKIT_URL ?? '').trim() === (agent.LIVEKIT_URL ?? '').trim();
  return check(name, same, 'the page and the agent would join different projects', 'warn');
}

/** Clips are optional: without approved ones every line is spoken by the voice provider. */
export function clipChecks(manifest: ClipManifest): Check[] {
  return LANGS.map((lang) => {
    const approved = manifest.clips.filter((c) => c.lang === lang && c.approved).length;
    return {
      name: `approved clips (${lang})`,
      level: approved > 0 ? 'ok' : 'warn',
      note: approved > 0 ? `${String(approved)} approved` : 'none approved; the voice provider speaks every line',
    };
  });
}

/** The agent runs from its own venv (docs/voice-call.md), so that Python is the one to judge, not the system's. */
export function agentPython(exists: (path: string) => boolean): string {
  return ['agent/.venv/Scripts/python.exe', 'agent/.venv/bin/python'].find(exists) ?? 'python';
}

export function pythonCheck(version: string | null): Check {
  const match = /Python 3\.(\d+)/.exec(version ?? '');
  const minor = match === null ? -1 : Number(match[1]);
  if (minor < 0) return { name: 'python', level: 'missing', note: 'install Python 3.11-3.13 to run agent/' };
  if (minor < 11) return { name: 'python', level: 'missing', note: 'agent/ needs Python 3.11 or newer' };
  return { name: 'python', level: minor > 13 ? 'warn' : 'ok', note: minor > 13 ? 'livekit-agents on this Python is untested; 3.11-3.13 is safest' : '' };
}

export function allReady(checks: readonly Check[]): boolean {
  return checks.every((c) => c.level !== 'missing');
}
