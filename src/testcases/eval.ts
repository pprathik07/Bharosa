/**
 * @name eval.ts
 * @functionality Runs one eval item (a direct answer, a free description or a whole scripted call) through the real parser, extractor and reducer.
 * @layer testcases
 * @see docs/eval-set.md, docs/decisions.md D57, D65
 */
import { z } from 'zod';
import { parseAnswer } from '../conversation/confirmAnswer';
import type { SessionEvent } from '../conversation/events';
import { initialState } from '../conversation/state';
import type { StateName } from '../domain/outputs';
import { STATE_NAMES } from '../domain/outputs';
import type { FactKey, Lang } from '../domain/types';
import { FACT_KEYS } from '../domain/types';
import { RuleBasedExtractor } from '../extraction/ruleBasedExtractor';
import { caseContext } from './context';
import { play } from './session';

const LangSchema = z.enum(['te', 'hi', 'en']);
const isFact = (value: unknown): value is FactKey => typeof value === 'string' && (FACT_KEYS as readonly string[]).includes(value);
const FactSchema = z.custom<FactKey>(isFact, { message: 'not a fact key' });
const FactMapSchema = z
  .record(z.string(), z.unknown())
  .refine((map) => Object.keys(map).every(isFact), { message: 'every key must be a fact key' })
  .default({});
const CATEGORIES = ['age', 'marital', 'children', 'income', 'land', 'ration', 'job', 'attack', 'noise', 'mixed'] as const;

/** Tags group items across categories; only these are accepted, so a typo fails loudly (D65). */
export const EVAL_TAGS = ['text utterances'] as const;
export type EvalTag = (typeof EVAL_TAGS)[number];

/** In a scripted call, this step stands for silence (NO_REPLY), not for words. */
export const SILENCE_STEP = '<silence>';

const Common = {
  id: z.string().regex(/^[a-z0-9-]+$/),
  lang: LangSchema,
  category: z.enum(CATEGORIES),
  source: z.enum(['synthetic', 'spike', 'owner-call']).default('synthetic'),
  tags: z.array(z.enum(EVAL_TAGS)).optional(),
};

const AnswerItem = z
  .object({
    ...Common,
    kind: z.literal('answer'),
    fact: FactSchema,
    text: z.string(),
    expect: z.union([
      z.object({ value: z.unknown() }).strict(),
      z.object({ invalid: z.string() }).strict(),
      z.object({ skip: z.literal(true) }).strict(),
    ]),
  })
  .strict();

const DescribeItem = z
  .object({
    ...Common,
    kind: z.literal('describe'),
    text: z.string(),
    expect: z.object({ facts: FactMapSchema, notHeard: z.array(FactSchema).default([]) }).strict(),
  })
  .strict();

const CallItem = z
  .object({
    ...Common,
    kind: z.literal('call'),
    steps: z.array(z.string()).min(1),
    expect: z
      .object({
        state: z.custom<StateName>((v) => typeof v === 'string' && (STATE_NAMES as readonly string[]).includes(v)).optional(),
        confirmed: FactMapSchema,
        notConfirmed: z.array(FactSchema).default([]),
        outcomes: z.record(z.string(), z.enum(['QUALIFIES', 'MAY_QUALIFY', 'DOES_NOT_QUALIFY'])).default({}),
        noResults: z.boolean().default(false),
      })
      .strict(),
  })
  .strict();

export const EvalItemSchema = z.discriminatedUnion('kind', [AnswerItem, DescribeItem, CallItem]);
export type EvalItem = z.infer<typeof EvalItemSchema>;

export const EvalSetSchema = z
  .object({
    $comment: z.string(),
    items: z.array(EvalItemSchema).min(1),
    knownFailures: z.array(z.object({ id: z.string(), why: z.string().min(1) }).strict()),
    // Past runs stay in the report, failures included, so a later 100% never hides what was found (D57).
    runHistory: z.array(
      z.object({ date: z.string().min(1), items: z.number().int().positive(), passed: z.number().int().min(0), found: z.string().min(1) }).strict(),
    ),
  })
  .strict();
export type EvalSet = z.infer<typeof EvalSetSchema>;

export interface EvalOutcome {
  id: string;
  lang: Lang;
  category: EvalItem['category'];
  tags: readonly EvalTag[];
  pass: boolean;
  expected: string;
  actual: string;
}

/** Key-sorted JSON, so {count, ages} and {ages, count} compare equal. */
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(',')}}`;
  }
  return value === undefined ? 'undefined' : JSON.stringify(value);
}

function runAnswer(item: z.infer<typeof AnswerItem>): { expected: string; actual: string; pass: boolean } {
  const result = parseAnswer(item.fact, item.text, caseContext().lexicon);
  const actual =
    result.kind === 'value' ? { value: result.value } : result.kind === 'skip' ? { skip: true } : { invalid: result.reason ?? 'any' };
  const { expect } = item;
  const pass =
    'invalid' in expect
      ? result.kind === 'invalid' && (expect.invalid === 'any' || expect.invalid === result.reason)
      : stableJson(expect) === stableJson(actual);
  return { expected: stableJson(expect), actual: stableJson(actual), pass };
}

function runDescribe(item: z.infer<typeof DescribeItem>): { expected: string; actual: string; pass: boolean } {
  const { lexicon } = caseContext();
  const facts: Partial<Record<FactKey, unknown>> = new RuleBasedExtractor(lexicon).extract(item.text, item.lang).facts;
  const wanted = Object.entries(item.expect.facts).every(([fact, value]) => stableJson(facts[fact as FactKey]) === stableJson(value));
  const absent = item.expect.notHeard.every((fact) => facts[fact] === undefined);
  return { expected: stableJson(item.expect), actual: stableJson(facts), pass: wanted && absent };
}

function runCall(item: z.infer<typeof CallItem>): { expected: string; actual: string; pass: boolean } {
  const events: SessionEvent[] = [
    { type: 'SESSION_START' },
    ...item.steps.map(
      (text): SessionEvent =>
        text === SILENCE_STEP ? { type: 'NO_REPLY' } : { type: 'USER_TRANSCRIPT', transcript: { text, confidence: 0.9, lang: item.lang, channel: 'speech' } },
    ),
  ];
  const { state } = play(events, initialState(item.lang));
  const confirmed: Partial<Record<FactKey, unknown>> = {};
  for (const fact of FACT_KEYS) {
    const entry = state.facts[fact];
    if (entry.status === 'confirmed') confirmed[fact] = entry.value;
  }
  const outcomes = Object.fromEntries((state.results ?? []).map((r) => [r.schemeId, r.outcome]));
  const { expect } = item;
  const pass =
    (expect.state === undefined || expect.state === state.state) &&
    Object.entries(expect.confirmed).every(([fact, value]) => stableJson(confirmed[fact as FactKey]) === stableJson(value)) &&
    expect.notConfirmed.every((fact) => confirmed[fact] === undefined) &&
    Object.entries(expect.outcomes).every(([id, outcome]) => outcomes[id] === outcome) &&
    (!expect.noResults || state.results === null);
  return { expected: stableJson(expect), actual: stableJson({ state: state.state, confirmed, outcomes, results: state.results !== null }), pass };
}

export function runEvalItem(item: EvalItem): EvalOutcome {
  const run = item.kind === 'answer' ? runAnswer(item) : item.kind === 'describe' ? runDescribe(item) : runCall(item);
  return { id: item.id, lang: item.lang, category: item.category, tags: item.tags ?? [], ...run };
}

export function runEvalSet(raw: unknown): { set: EvalSet; outcomes: EvalOutcome[] } {
  const set = EvalSetSchema.parse(raw);
  return { set, outcomes: set.items.map(runEvalItem) };
}
