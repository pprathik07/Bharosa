/**
 * @name agentPurity.test.ts
 * @functionality Proves the Python call agent and the spike kit are only speech adapters and measurements: no scheme IDs, no rule thresholds, no scheme data, no verdict logic, no LLM, no script text.
 * @layer tests
 * @see docs/voice-call.md (Agent behaviour), docs/decisions.md D46, D49, D61, D62, edge.md N1
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadSchemes } from '../src/domain/schemes';

const ROOT = join(__dirname, '..');
const AGENT = join(ROOT, 'agent');
const SPIKE = join(ROOT, 'spike');
const SKIP_DIRS = new Set(['tests', '.venv', '__pycache__']);

function agentSources(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return SKIP_DIRS.has(name) ? [] : agentSources(path);
    return name.endsWith('.py') || name === 'requirements.txt' ? [path] : [];
  });
}

const schemesFile = loadSchemes(JSON.parse(readFileSync(join(ROOT, 'data/schemes/telangana.json'), 'utf8')), 'telangana.json');
const schemeIds = schemesFile.schemes.map((s) => s.id);
// Income and land thresholds are the numbers a copied rule would carry; small ages would match timers.
const thresholds = [
  ...new Set(
    JSON.stringify(schemesFile.schemes)
      .match(/"value":\s*\d{4,}/g)
      ?.map((m) => m.replace(/\D/g, '')) ?? [],
  ),
];

const FORBIDDEN: readonly [string, RegExp][] = [
  ['scheme data', /data[\\/]schemes|telangana\.json/],
  ['verdict wording', /eligib|qualif/i],
  ['an LLM plugin', /\b(openai|anthropic|google|groq|gemini|langchain|langgraph)\b|\bllm\s*=/i],
  ['Telugu or Devanagari text', /\p{Script=Telugu}|\p{Script=Devanagari}/u],
];

const files = [...agentSources(AGENT), ...agentSources(SPIKE)];

describe('agent purity (N1: code decides, the agent only listens and speaks)', () => {
  it('finds the agent sources', () => {
    expect(files.map((f) => relative(ROOT, f).replace(/\\/g, '/'))).toEqual(
      expect.arrayContaining(['agent/bharosa_agent.py', 'agent/bharosa_call/flow.py', 'agent/requirements.txt', 'spike/sarvam_stt.py', 'spike/cartesia_tts.py']),
    );
    expect(schemeIds.length).toBeGreaterThan(0);
    expect(thresholds.length).toBeGreaterThan(0);
  });

  it.each(files.map((f) => [relative(ROOT, f), f]))('%s holds no rules, scheme data, verdicts, LLM or script text', (_name, path) => {
    const text = readFileSync(path, 'utf8');
    const found = [
      ...FORBIDDEN.filter(([, pattern]) => pattern.test(text)).map(([label]) => label),
      ...schemeIds.filter((id) => text.includes(id)).map((id) => `scheme id ${id}`),
      ...thresholds.filter((n) => new RegExp(`\\b${n}\\b`).test(text)).map((n) => `threshold ${n}`),
    ];
    expect(found).toEqual([]);
  });
});

describe('caller hang-up (D75)', () => {
  it('ends the job when the caller leaves, so the recording uploads before the worker can stop', () => {
    const glue = readFileSync(join(AGENT, 'bharosa_agent.py'), 'utf8');
    const handler = glue.slice(glue.indexOf('def _left('), glue.indexOf('ctx.add_shutdown_callback'));
    expect(handler).toMatch(/ctx\.shutdown\(reason="caller left"\)/);
  });
});

describe('agent log level (D70, N8)', () => {
  it('starts the worker at INFO, because LiveKit DEBUG lines carry the spoken text', () => {
    const glue = readFileSync(join(AGENT, 'bharosa_agent.py'), 'utf8');
    expect(glue).toMatch(/WorkerOptions\([^)]*log_level=AGENT_LOG_LEVEL/);
  });
});
