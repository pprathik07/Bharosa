/**
 * @name extractSchema.ts
 * @functionality Provider-neutral parts of the optional model extractor: the fixed output schema, the prompt and strict validation.
 * @layer server (optional, key-gated)
 * @see docs/system-design.md §11, docs/decisions.md D2, D36
 */
import type { ExtractionResult } from '../src/extraction/extractor';
import { ExtractionResultSchema } from '../src/extraction/extractor';

export type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

export interface ModelConfig {
  apiKey: string;
  model: string;
}

const nullable = (type: string): object => ({ anyOf: [{ type }, { type: 'null' }] });

/** Every key is required but may be null, so the model must say "not mentioned" instead of guessing. */
export const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['facts', 'schemeKeywordFound'],
  properties: {
    schemeKeywordFound: { type: 'boolean' },
    facts: {
      type: 'object',
      additionalProperties: false,
      required: ['age', 'maritalStatus', 'childrenCount', 'childAges', 'landAcres', 'monthlyIncome', 'rationCard', 'occupation'],
      properties: {
        age: nullable('integer'),
        maritalStatus: { anyOf: [{ type: 'string', enum: ['widowed', 'married', 'separated', 'divorced', 'single'] }, { type: 'null' }] },
        childrenCount: nullable('integer'),
        childAges: { type: 'array', items: { type: 'integer' } },
        landAcres: nullable('number'),
        monthlyIncome: nullable('integer'),
        rationCard: nullable('boolean'),
        occupation: nullable('string'),
      },
    },
  },
} as const;

export const SYSTEM_PROMPT = [
  'You extract facts from one short sentence a person said about herself, in Telugu, Hindi, English or a mix.',
  'Return only facts she stated. Use null for anything not stated; never guess or infer.',
  'Numbers may be spoken as words in any of the three languages; convert them to digits.',
  'monthlyIncome is rupees per month; if she gave a daily, weekly or yearly figure, use null (never convert).',
  'maritalStatus is widowed only if her husband or wife died; separated if they left or live apart; divorced; single if never married.',
  'age is her own age only; never use the age of her husband, child or another person.',
  'landAcres is land she owns, in acres; "no land" is 0.',
  'occupation is a short lowercase English label with underscores, e.g. daily_wage, farmer, tailor.',
  'childAges lists only ages she said; leave it empty if none were said.',
  'If she corrects herself ("no, I mean ..."), use the corrected value.',
  'schemeKeywordFound is true if she mentions a pension, scholarship, ration card, housing, training or welfare scheme.',
].join('\n');

interface ModelFacts {
  age: number | null;
  maritalStatus: 'widowed' | 'married' | 'separated' | 'divorced' | 'single' | null;
  childrenCount: number | null;
  childAges: number[];
  landAcres: number | null;
  monthlyIncome: number | null;
  rationCard: boolean | null;
  occupation: string | null;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Turns the model's null-filled object into our strict extraction shape; anything off-shape is rejected. */
export function toExtraction(raw: unknown, lang: ExtractionResult['lang']): ExtractionResult | null {
  if (!isRecord(raw) || !isRecord(raw.facts)) return null;
  const f = raw.facts as Partial<ModelFacts>;
  const facts: Record<string, unknown> = {};
  if (f.age != null) facts.age = f.age;
  if (f.maritalStatus != null) facts.maritalStatus = f.maritalStatus;
  if (f.childrenCount != null) facts.children = { count: f.childrenCount, ages: f.childAges ?? [] };
  if (f.landAcres != null) facts.landAcres = f.landAcres;
  if (f.monthlyIncome != null) facts.monthlyIncome = f.monthlyIncome;
  if (f.rationCard != null) facts.rationCard = f.rationCard;
  if (f.occupation != null && f.occupation !== '') facts.occupation = f.occupation;
  const parsed = ExtractionResultSchema.safeParse({ facts, schemeKeywordFound: raw.schemeKeywordFound, lang });
  return parsed.success ? parsed.data : null;
}
