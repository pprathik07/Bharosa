/**
 * @name main.ts
 * @functionality `npm run turn`: starts the turn service on 127.0.0.1 (TURN_PORT, default 8787); refuses to start without TURN_TOKEN.
 * @layer turnservice
 * @see docs/voice-call.md (Running it), docs/decisions.md D46, D61
 */
import { loadEnvFile } from '../envFile';
import { DEFAULT_TURN_PORT, turnEnv } from './env';
import { callContext, readClipsFile } from './context';
import { DailyCallCount, SessionStore } from './sessions';
import { createTurnServer } from './server';

loadEnvFile('server/.env');
const env = turnEnv(process.env);
if (env === null) {
  console.error('turn: TURN_TOKEN is not set in server/.env (16+ characters, the same value as in agent/.env). Not starting.');
  process.exit(1);
}

const now = (): number => Date.now();
const server = createTurnServer({
  token: env.token,
  now,
  deps: {
    store: new SessionStore(now),
    daily: new DailyCallCount(now, env.maxCallsPerDay),
    ctx: callContext(),
    clips: readClipsFile('public/clips/manifest.json'),
    defaultLang: env.defaultLang,
    log: (event) => {
      console.info(JSON.stringify(event));
    },
  },
  logTurn: (entry) => {
    console.info(JSON.stringify(entry));
  },
});

// Loopback only: the agent runs on the same laptop, and nothing else should reach the engine.
server.listen(env.port, '127.0.0.1', () => {
  console.info(`turn: listening on http://127.0.0.1:${String(env.port)}/turn (default ${String(DEFAULT_TURN_PORT)})`);
});
