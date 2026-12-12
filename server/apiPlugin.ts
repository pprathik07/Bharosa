/**
 * @name apiPlugin.ts
 * @functionality Dev-server routes for the optional model extractor, spoken replies and the call page; keys stay server-side.
 * @layer server (optional, key-gated)
 * @see docs/system-design.md §11, docs/decisions.md D2, D36, D59, D61
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { CALL_STATUS_PATH, callConfig, handleCallStatus, handleToken, TOKEN_PATH } from './callRoutes';
import { readTextRequest, send } from './http';
import { SPEECH_PATH, speechHandler } from './speechRoute';
import type { Plugin } from 'vite';
import type { Lang } from '../src/domain/types';
import type { FetchFn, ModelConfig } from './extractSchema';
import { extractWithGemini, GEMINI_DEFAULT_MODEL } from './geminiExtract';

export const STATUS_PATH = '/api/extract/status';
export const EXTRACT_PATH = '/api/extract';
const SERVER_TIMEOUT_MS = 3800;

type ExtractFn = (text: string, lang: Lang, config: ModelConfig, signal: AbortSignal, fetchFn?: FetchFn) => ReturnType<typeof extractWithGemini>;

export interface Provider {
  name: 'gemini';
  extract: ExtractFn;
  config: ModelConfig;
}

/** Gemini is the only provider (D59); no key means basic mode. */
export function chooseProvider(env: Readonly<Record<string, string | undefined>>): Provider | null {
  const set = (value: string | undefined): value is string => value !== undefined && value.trim() !== '';
  const model = (fallback: string): string => (set(env.MODEL_NAME) ? env.MODEL_NAME.trim() : fallback);
  if (set(env.GEMINI_API_KEY)) return { name: 'gemini', extract: extractWithGemini, config: { apiKey: env.GEMINI_API_KEY.trim(), model: model(GEMINI_DEFAULT_MODEL) } };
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
  // Without a Gemini key, replies use the browser's own voices.
  const geminiKey = env.GEMINI_API_KEY?.trim() ?? '';
  const speech = geminiKey === '' ? null : speechHandler(geminiKey);
  const call = callConfig(env);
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
        if (path === CALL_STATUS_PATH && req.method === 'GET') {
          void handleCallStatus(res, call);
          return;
        }
        if (path === TOKEN_PATH && req.method === 'GET') {
          handleToken(res, call, Math.floor(Date.now() / 1000), req.url ?? '');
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
