/**
 * @name apiPlugin.ts
 * @functionality Dev-server routes for the optional model extractor and spoken replies; keys stay server-side.
 * @layer server (optional, key-gated)
 * @see docs/system-design.md §11, docs/decisions.md D2, D36
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readTextRequest, send } from './http';
import { SPEECH_PATH, speechHandler } from './speechRoute';
import type { Plugin } from 'vite';
import type { Lang } from '../src/domain/types';
import { CLAUDE_DEFAULT_MODEL, extractWithClaude } from './claudeExtract';
import type { FetchFn, ModelConfig } from './extractSchema';
import { extractWithGemini, GEMINI_DEFAULT_MODEL } from './geminiExtract';

export const STATUS_PATH = '/api/extract/status';
export const EXTRACT_PATH = '/api/extract';
const SERVER_TIMEOUT_MS = 3800;

type ExtractFn = (text: string, lang: Lang, config: ModelConfig, signal: AbortSignal, fetchFn?: FetchFn) => ReturnType<typeof extractWithGemini>;

export interface Provider {
  name: 'gemini' | 'claude';
  extract: ExtractFn;
  config: ModelConfig;
}

/** Whichever key is set picks the provider (Gemini first, as the free option); none means basic mode. */
export function chooseProvider(env: Readonly<Record<string, string | undefined>>): Provider | null {
  const set = (value: string | undefined): value is string => value !== undefined && value.trim() !== '';
  const model = (fallback: string): string => (set(env.MODEL_NAME) ? env.MODEL_NAME.trim() : fallback);
  if (set(env.GEMINI_API_KEY)) return { name: 'gemini', extract: extractWithGemini, config: { apiKey: env.GEMINI_API_KEY.trim(), model: model(GEMINI_DEFAULT_MODEL) } };
  if (set(env.ANTHROPIC_API_KEY)) return { name: 'claude', extract: extractWithClaude, config: { apiKey: env.ANTHROPIC_API_KEY.trim(), model: model(CLAUDE_DEFAULT_MODEL) } };
  return null;
}

async function handleExtract(req: IncomingMessage, res: ServerResponse, provider: Provider): Promise<void> {
  const request = await readTextRequest(req);
  if (request === null) {
    send(res, 400, { error: 'bad_request' });
    return;
  }
  const { text, lang } = request;
  const result = await provider.extract(text, lang, provider.config, AbortSignal.timeout(SERVER_TIMEOUT_MS)).catch(() => null);
  // Only the outcome is logged, never the sentence or the facts (AGENTS.md rule 9).
  console.info(`[extract] ${provider.name} ${result === null ? 'fallback' : 'ok'}`);
  if (result === null) send(res, 502, { error: 'model_unavailable' });
  else send(res, 200, result);
}

/** With no key, the status route says so and the app stays in basic mode; nothing else changes. */
export function bharosaApi(env: Readonly<Record<string, string | undefined>>): Plugin {
  const provider = chooseProvider(env);
  // Speech is Gemini-only (the Claude API has no text-to-speech); without a Gemini key replies use browser voices.
  const geminiKey = env.GEMINI_API_KEY?.trim() ?? '';
  const speech = geminiKey === '' ? null : speechHandler(geminiKey);
  return {
    name: 'bharosa-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        if (path === STATUS_PATH && req.method === 'GET') {
          send(res, 200, { model: provider !== null, speech: speech !== null });
          return;
        }
        if (path === EXTRACT_PATH && req.method === 'POST') {
          if (provider === null) send(res, 503, { error: 'no_key' });
          else void handleExtract(req, res, provider);
          return;
        }
        if (path === SPEECH_PATH && req.method === 'POST') {
          if (speech === null) send(res, 503, { error: 'no_key' });
          else void speech(req, res);
          return;
        }
        next();
      });
    },
  };
}
