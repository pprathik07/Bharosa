/**
 * @name claudeExtract.ts
 * @functionality Optional fact extraction through the Claude Messages API: fixed JSON schema in, strict validation out.
 * @layer server (optional, key-gated)
 * @see docs/system-design.md §11, docs/decisions.md D2, D36
 */
import type { ExtractionResult } from '../src/extraction/extractor';
import type { FetchFn, ModelConfig } from './extractSchema';
import { isRecord, OUTPUT_SCHEMA, SYSTEM_PROMPT, toExtraction } from './extractSchema';

export const CLAUDE_DEFAULT_MODEL = 'claude-opus-5-5';
const API_URL = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2026-10-21';

function responseText(body: unknown): string | null {
  if (!isRecord(body) || body.stop_reason === 'refusal' || !Array.isArray(body.content)) return null;
  const block: unknown = body.content.find((b: unknown) => isRecord(b) && b.type === 'text');
  return isRecord(block) && typeof block.text === 'string' ? block.text : null;
}

/** Returns null on any failure: the caller falls back to the rule-based extractor (D2). */
export async function extractWithClaude(
  text: string,
  lang: ExtractionResult['lang'],
  config: ModelConfig,
  signal: AbortSignal,
  fetchFn: FetchFn = fetch,
): Promise<ExtractionResult | null> {
  const response = await fetchFn(API_URL, {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', 'x-api-key': config.apiKey, 'anthropic-version': API_VERSION },
    body: JSON.stringify({
      model: config.model,
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: OUTPUT_SCHEMA } },
      messages: [{ role: 'user', content: text }],
    }),
  });
  if (!response.ok) return null;
  const output = responseText(await response.json());
  if (output === null) return null;
  try {
    return toExtraction(JSON.parse(output), lang);
  } catch {
    return null;
  }
}
