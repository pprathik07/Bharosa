/**
 * @name preflight.ts
 * @functionality `npm run preflight`: before a live call, prints green/red for the call settings, the turn service, the app's call route, Python and LiveKit, and the clips. Prints names, never values.
 * @layer scripts
 * @see docs/voice-call.md (Before a live call), docs/decisions.md D61
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from '../server/envFile';
import type { Check } from './preflightChecks';
import { agentPython, allReady, clipChecks, keyChecks, pythonCheck, recordingCheck } from './preflightChecks';
import { readManifest } from './clips/manifestFile';

const readEnv = (path: string): Record<string, string> => (existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {});

async function reachable(url: string): Promise<boolean> {
  try {
    const reply = await fetch(url, { signal: AbortSignal.timeout(2000) });
    return reply.ok;
  } catch {
    return false;
  }
}

function run(command: string, args: readonly string[]): string | null {
  try {
    return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const server = readEnv('server/.env');
  const agent = readEnv('agent/.env');
  const port = (server.TURN_PORT ?? '').trim() || '8787';
  const appPort = process.env.APP_PORT ?? '5173';
  const statusReply = await fetch(`http://localhost:${appPort}/api/call/status`, { signal: AbortSignal.timeout(2000) })
    .then((r) => (r.ok ? r.text() : ''))
    .catch(() => '');
  const pythonExe = agentPython(existsSync);
  const python = run(pythonExe, ['--version']);
  const livekit = python === null ? null : run(pythonExe, ['-c', 'import livekit.agents as a; print(a.__version__)']);
  const checks: Check[] = [
    ...keyChecks(server, agent),
    recordingCheck(agent),
    { name: 'turn service (npm run turn)', level: (await reachable(`http://127.0.0.1:${port}/health`)) ? 'ok' : 'missing', note: 'start it with npm run turn' },
    {
      name: `app call route (npm run dev on ${appPort})`,
      level: statusReply.includes('"ready":true') ? 'ok' : 'missing',
      note: statusReply === '' ? 'start npm run dev (or set APP_PORT)' : 'the app says the call is not ready; restart npm run dev after editing server/.env',
    },
    pythonCheck(python),
    { name: 'livekit-agents installed', level: livekit === null ? 'missing' : 'ok', note: livekit === null ? 'pip install -r agent/requirements.txt' : livekit },
    ...clipChecks(readManifest()),
  ];
  const mark = { ok: '[ok]  ', missing: '[MISS]', warn: '[warn]' } as const;
  for (const c of checks) console.info(`${mark[c.level]} ${c.name}${c.note === '' ? '' : ` - ${c.note}`}`);
  console.info('[hand] microphone: open /call in Chrome, allow the mic, and say a word; the captions should show it.');
  console.info(allReady(checks) ? '\npreflight: ready for a live call' : '\npreflight: not ready (fix the [MISS] lines); the browser flow still works');
  process.exitCode = allReady(checks) ? 0 : 1;
}

void main();
