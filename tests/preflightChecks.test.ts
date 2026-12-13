/**
 * @name preflightChecks.test.ts
 * @functionality The preflight readiness rules: missing settings are named, tokens are compared but never shown, clips and Python are reported honestly.
 * @layer tests
 * @see scripts/preflightChecks.ts, docs/voice-call.md (Before a live call)
 */
import { describe, expect, it } from 'vitest';
import { agentPython, allReady, clipChecks, keyChecks, pythonCheck, recordingCheck } from '../scripts/preflightChecks';

const TOKEN = 'same-'.repeat(4);
const LIVEKIT = { LIVEKIT_URL: 'wss://example.invalid', LIVEKIT_API_KEY: 'k', LIVEKIT_API_SECRET: 's' };
const SERVER = { CALL_ENABLED: 'true', TURN_TOKEN: TOKEN, ...LIVEKIT };
const AGENT = { ...LIVEKIT, TURN_TOKEN: TOKEN, SARVAM_API_KEY: 'x', CARTESIA_API_KEY: 'y', CARTESIA_VOICE_HI: 'own' };

describe('preflight key checks', () => {
  it('is ready when both files are complete', () => {
    expect(allReady(keyChecks(SERVER, AGENT))).toBe(true);
  });

  it('names what is missing with empty files', () => {
    const missing = keyChecks({}, {}).filter((c) => c.level === 'missing').map((c) => c.name);
    expect(missing).toEqual(
      expect.arrayContaining(['server/.env: CALL_ENABLED', 'server/.env: LIVEKIT_API_SECRET', 'agent/.env: SARVAM_API_KEY', 'agent/.env: CARTESIA_VOICE_TE/_HI/_EN']),
    );
  });

  it('refuses mismatched tokens and never prints a value', () => {
    const checks = keyChecks(SERVER, { ...AGENT, TURN_TOKEN: 'other-'.repeat(4) });
    expect(allReady(checks)).toBe(false);
    const text = JSON.stringify(checks);
    for (const secret of [TOKEN, 'other-other-', 'own', 'wss://example.invalid']) expect(text).not.toContain(secret);
  });

  it('never shows the LiveKit URL match as ok when either URL is empty', () => {
    const urlCheck = (server: Record<string, string>, agent: Record<string, string>): string | undefined =>
      keyChecks(server, agent).find((c) => c.name.startsWith('LIVEKIT_URL'))?.level;
    expect(urlCheck({}, {})).toBe('missing');
    expect(urlCheck(SERVER, { ...AGENT, LIVEKIT_URL: '' })).toBe('missing');
    expect(urlCheck({ ...SERVER, LIVEKIT_URL: '  ' }, AGENT)).toBe('missing');
    expect(urlCheck(SERVER, AGENT)).toBe('ok');
  });

  it('only warns when the LiveKit URLs differ', () => {
    const checks = keyChecks(SERVER, { ...AGENT, LIVEKIT_URL: 'wss://other.invalid' });
    expect(checks.find((c) => c.name.startsWith('LIVEKIT_URL'))?.level).toBe('warn');
    expect(allReady(checks)).toBe(true);
  });
});

describe('preflight clips and python', () => {
  it('warns per language without approved clips', () => {
    const checks = clipChecks({ clips: [{ key: 'greeting', lang: 'te', file: 'te/greeting.wav', textHash: 'h', source: 'human', approved: true }] });
    expect(checks.map((c) => c.level)).toEqual(['ok', 'warn', 'warn']);
  });

  it("checks the agent's own venv Python when it exists, else the system one", () => {
    const has = (paths: string[]) => (p: string): boolean => paths.includes(p);
    expect(agentPython(has(['agent/.venv/Scripts/python.exe']))).toBe('agent/.venv/Scripts/python.exe');
    expect(agentPython(has(['agent/.venv/bin/python']))).toBe('agent/.venv/bin/python');
    expect(agentPython(has([]))).toBe('python');
  });

  it('wants Python 3.11 or newer and warns past 3.13', () => {
    expect(pythonCheck(null).level).toBe('missing');
    expect(pythonCheck('Python 3.10.4').level).toBe('missing');
    expect(pythonCheck('Python 3.12.1').level).toBe('ok');
    expect(pythonCheck('Python 3.14.7').level).toBe('warn');
  });
});

describe('recordingCheck (D74)', () => {
  it('warns while calls are recorded, and is ok when they are not', () => {
    expect(recordingCheck({ RECORD_CALLS: 'true' }).level).toBe('warn');
    expect(recordingCheck({ RECORD_CALLS: 'true' }).note).toBe('recording is ON: say so in the disclosure');
    expect(recordingCheck({}).level).toBe('ok');
    expect(recordingCheck({ RECORD_CALLS: 'false' }).level).toBe('ok');
    expect(recordingCheck({}).level).toBe('ok');
  });

  it('a warning never blocks the call', () => {
    expect(allReady([recordingCheck({ RECORD_CALLS: 'true' })])).toBe(true);
  });
});
