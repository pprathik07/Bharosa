/**
 * @name geminiExtract.ts
 * @functionality Optional fact extraction through the Gemini generateContent API: fixed JSON schema in, strict validation out.
 * @layer server (optional, key-gated)
 * @see docs/system-design.md §11, docs/decisions.md D2, D36
 */
import type { ExtractionResult } from '../src/extraction/extractor';
import type { FetchFn, ModelConfig } from './extractSchema';
import { isRecord, SYSTEM_PROMPT, toExtraction } from './extractSchema';

export const GEMINI_DEFAULT_MODEL = 'gemini-flash-lite-latest';
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

const nullable = (type: string): object => ({ type, nullable: true });

/** Gemini takes an OpenAPI-style schema; same fields as OUTPUT_SCHEMA, every one required but nullable. */
export const GEMINI_SCHEMA = {
  type: 'OBJECT',
  required: ['facts', 'schemeKeywordFound'],
  properties: {
    schemeKeywordFound: { type: 'BOOLEAN' },
    facts: {
      type: 'OBJECT',
      required: ['age', 'maritalStatus', 'childrenCount', 'childAges', 'landAcres', 'monthlyIncome', 'rationCard', 'occupation'],
      properties: {
        age: nullable('INTEGER'),
        maritalStatus: { type: 'STRING', enum: ['widowed', 'married', 'separated', 'divorced', 'single'], nullable: true },
        childrenCount: nullable('INTEGER'),
        childAges: { type: 'ARRAY', items: { type: 'INTEGER' } },
        landAcres: nullable('NUMBER'),
        monthlyIncome: nullable('INTEGER'),
        rationCard: nullable('BOOLEAN'),
        occupation: nullable('STRING'),
      },
    },
  },
} as const;

function responseText(body: unknown): string | null {
  if (!isRecord(body) || !Array.isArray(body.candidates)) return null;
  const candidate: unknown = body.candidates[0];
  if (!isRecord(candidate) || !isRecord(candidate.content) || !Array.isArray(candidate.content.parts)) return null;
  const part: unknown = candidate.content.parts.find((p: unknown) => isRecord(p) && typeof p.text === 'string');
  return isRecord(part) && typeof part.text === 'string' ? part.text : null;
}

/** Returns null on any failure: the caller falls back to the rule-based extractor (D2). */
export async function extractWithGemini(
  text: string,
  lang: ExtractionResult['lang'],
  config: ModelConfig,
  signal: AbortSignal,
  fetchFn: FetchFn = fetch,
): Promise<ExtractionResult | null> {
  const response = await fetchFn(`${API_BASE}/${encodeURIComponent(config.model)}:generateContent`, {
    method: 'POST',
    signal,
    // The key goes in a header, never in the URL, so it cannot end up in a request log.
    headers: { 'content-type': 'application/json', 'x-goog-api-key': config.apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: GEMINI_SCHEMA },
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
