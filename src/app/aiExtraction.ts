/**
 * @name aiExtraction.ts
 * @functionality Asks the dev server what its keys allow (extraction, speech); runs model extraction with a 4 s cap and falls back to rules.
 * @layer app (UI)
 * @see docs/system-design.md §11, docs/decisions.md D2, D36
 */
import { useEffect, useState } from 'react';
import type { Lang } from '../domain/types';
import type { ExtractionResult, Extractor } from '../extraction/extractor';
import { ExtractionResultSchema } from '../extraction/extractor';
import { mergeExtraction } from '../extraction/mergeExtraction';

export const MODEL_TIMEOUT_MS = 4000;
const STATUS_URL = '/api/extract/status';
const EXTRACT_URL = '/api/extract';

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

export interface ServerFeatures {
  model: boolean;
  speech: boolean;
}

const NONE: ServerFeatures = { model: false, speech: false };

/** What the dev server can do with its keys; a static host (Docker, nginx) answers neither. */
export async function serverFeatures(fetchFn: FetchFn = fetch): Promise<ServerFeatures> {
  try {
    const response = await fetchFn(STATUS_URL);
    if (!response.ok) return NONE;
    const body: unknown = await response.json();
    if (typeof body !== 'object' || body === null) return NONE;
    return { model: 'model' in body && body.model === true, speech: 'speech' in body && body.speech === true };
  } catch {
    return NONE;
  }
}

async function askModel(text: string, lang: Lang, fetchFn: FetchFn, timeoutMs: number): Promise<ExtractionResult | null> {
  try {
    const response = await fetchFn(EXTRACT_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, lang }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    // Validated again here: the browser trusts nothing that crossed the network (AGENTS.md rule 7).
    const parsed = ExtractionResultSchema.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export interface ModelExtraction {
  extraction: ExtractionResult;
  usedModel: boolean;
}

/** The rule-based result is always computed; the model can only add to it, and any failure leaves it alone. */
export async function extractWithModel(
  text: string,
  lang: Lang,
  rules: Extractor,
  fetchFn: FetchFn = fetch,
  timeoutMs: number = MODEL_TIMEOUT_MS,
): Promise<ModelExtraction> {
  const baseline = rules.extract(text, lang);
  const model = await askModel(text, lang, fetchFn, timeoutMs);
  return { extraction: mergeExtraction(baseline, model), usedModel: model !== null };
}

/** Checks once per page load; memory only (D19). */
export function useServerFeatures(): ServerFeatures {
  const [available, setAvailable] = useState<ServerFeatures>(NONE);
  useEffect(() => {
    let live = true;
    void serverFeatures().then((features) => {
      if (live) setAvailable(features);
    });
    return () => {
      live = false;
    };
  }, []);
  return available;
}
