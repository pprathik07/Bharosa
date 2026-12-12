/**
 * @name schemes.ts
 * @functionality Zod validation of scheme JSON: SAMPLE/VERIFIED rules, typed conditions, no phone/address/URL text.
 * @layer domain (pure)
 * @see docs/data-model.md §2
 */
import { z } from 'zod';
import { SOURCE_URL_PLACEHOLDER } from './types';
import type { Scheme, SchemeFile } from './types';

const URL_LIKE = /(https?:\/\/|www\.|\.(com|in|org|gov|net|io)\b)/i;
const PHONE_LIKE = /\+?\d[\d\s-]{6,}\d/;
const PIN_CODE = /\b\d{6}\b/;
const ADDRESS_WORDS = /\b(road|rd|street|st|lane|nagar|colony|marg|plot|h\.?\s?no|door\s?no|pin\s?code|pincode)\b/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SNAKE_CASE = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
const MAX_DESCRIPTION_WORDS = 20;

const SafeText = z
  .string()
  .min(1)
  .refine((s) => !URL_LIKE.test(s), { message: 'must not contain a URL (only sourceUrl may)' });

const PlaceText = SafeText.refine((s) => !PHONE_LIKE.test(s), { message: 'must not contain a phone number' })
  .refine((s) => !PIN_CODE.test(s) && !ADDRESS_WORDS.test(s), { message: 'must not contain a street address' });

const Description = SafeText.refine((s) => s.trim().split(/\s+/).length <= MAX_DESCRIPTION_WORDS, {
  message: `must be at most ${String(MAX_DESCRIPTION_WORDS)} words`,
});

function localized<T extends z.ZodTypeAny>(text: T) {
  return z.object({ en: text, te: text.optional(), hi: text.optional() }).strict();
}

function localizedList<T extends z.ZodTypeAny>(text: T) {
  return z.object({ en: z.array(text), te: z.array(text).optional(), hi: z.array(text).optional() }).strict();
}

const NumberOp = z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte']);
const EqualityOp = z.enum(['eq', 'neq']);

// The value type is tied to the fact so a mismatch is rejected at load, never reached at runtime.
const ConditionSchema = z.discriminatedUnion('fact', [
  z.object({ fact: z.literal('age'), op: NumberOp, value: z.number().int().min(0).max(120) }).strict(),
  z.object({ fact: z.literal('landAcres'), op: NumberOp, value: z.number().min(0) }).strict(),
  z.object({ fact: z.literal('monthlyIncome'), op: NumberOp, value: z.number().int().min(0) }).strict(),
  z.object({ fact: z.literal('rationCard'), op: EqualityOp, value: z.boolean() }).strict(),
  z.object({ fact: z.literal('hasChildUnder18'), op: EqualityOp, value: z.boolean() }).strict(),
  z.object({ fact: z.literal('maritalStatus'), op: EqualityOp, value: z.enum(['widowed', 'married', 'separated', 'divorced', 'single']) }).strict(),
]);

type Provenance = { status: 'SAMPLE' | 'VERIFIED'; sourceUrl: string; date: string | null; dateField: string };

/** SAMPLE carries placeholders and no date; VERIFIED needs a real https source and the date it was checked. */
function checkProvenance(p: Provenance, ctx: z.RefinementCtx): void {
  if (p.status === 'VERIFIED') {
    if (p.date === null) ctx.addIssue({ code: 'custom', path: [p.dateField], message: 'VERIFIED requires a date' });
    if (!p.sourceUrl.startsWith('https://')) ctx.addIssue({ code: 'custom', path: ['sourceUrl'], message: 'VERIFIED requires an https:// URL' });
    return;
  }
  if (p.sourceUrl !== SOURCE_URL_PLACEHOLDER) {
    ctx.addIssue({ code: 'custom', path: ['sourceUrl'], message: `SAMPLE requires '${SOURCE_URL_PLACEHOLDER}'` });
  }
  if (p.date !== null) ctx.addIssue({ code: 'custom', path: [p.dateField], message: 'SAMPLE must have null' });
}

const RuleSchema = z
  .object({
    id: z.string().regex(/^R\d+$/),
    description: localized(Description),
    condition: ConditionSchema,
    status: z.enum(['SAMPLE', 'VERIFIED']),
    sourceUrl: z.string(),
    lastVerifiedAt: z.string().regex(ISO_DATE, 'must be an ISO date YYYY-MM-DD').nullable(),
  })
  .strict()
  .superRefine((rule, ctx) => {
    checkProvenance({ status: rule.status, sourceUrl: rule.sourceUrl, date: rule.lastVerifiedAt, dateField: 'lastVerifiedAt' }, ctx);
  });

const SchemeSchema = z
  .object({
    id: z.string().regex(SNAKE_CASE, 'must be snake_case'),
    name: localized(SafeText),
    status: z.enum(['SAMPLE', 'VERIFIED']),
    lastChecked: z.string().regex(ISO_DATE, 'must be an ISO date YYYY-MM-DD').nullable(),
    sourceUrl: z.string(),
    rules: z.array(RuleSchema).min(1).max(6),
    documents: localizedList(PlaceText),
    office: localized(PlaceText),
  })
  .strict()
  .superRefine((scheme, ctx) => {
    checkProvenance({ status: scheme.status, sourceUrl: scheme.sourceUrl, date: scheme.lastChecked, dateField: 'lastChecked' }, ctx);
    // A verified scheme cannot hide a rule nobody has checked.
    if (scheme.status === 'VERIFIED') {
      scheme.rules.forEach((rule, i) => {
        if (rule.status !== 'VERIFIED') ctx.addIssue({ code: 'custom', path: ['rules', i, 'status'], message: 'a VERIFIED scheme needs every rule VERIFIED' });
      });
    }
    const seen = new Set<string>();
    scheme.rules.forEach((rule, i) => {
      if (seen.has(rule.id)) ctx.addIssue({ code: 'custom', path: ['rules', i, 'id'], message: `duplicate rule id '${rule.id}'` });
      seen.add(rule.id);
    });
  });

const SchemeFileSchema = z
  .object({ $comment: z.string().optional(), state: z.string().regex(SNAKE_CASE, 'must be snake_case'), schemes: z.array(SchemeSchema).min(1) })
  .strict()
  .superRefine((file, ctx) => {
    const seen = new Set<string>();
    file.schemes.forEach((scheme, i) => {
      if (seen.has(scheme.id)) ctx.addIssue({ code: 'custom', path: ['schemes', i, 'id'], message: `duplicate scheme id '${scheme.id}'` });
      seen.add(scheme.id);
    });
  });

export interface DataIssue {
  field: string;
  message: string;
}

export class DataValidationError extends Error {
  readonly fileName: string;
  readonly issues: readonly DataIssue[];

  constructor(fileName: string, issues: readonly DataIssue[]) {
    super(`${fileName}: ${issues.map((i) => `${i.field}: ${i.message}`).join('; ')}`);
    this.name = 'DataValidationError';
    this.fileName = fileName;
    this.issues = issues;
  }
}

export function toDataIssues(error: z.ZodError): DataIssue[] {
  return error.issues.map((issue) => ({ field: issue.path.join('.') || '(root)', message: issue.message }));
}

// The JSON is handed in by the caller (D26) so this layer stays free of I/O.
export function loadSchemes(raw: unknown, fileName: string): SchemeFile {
  const parsed = SchemeFileSchema.safeParse(raw);
  if (!parsed.success) throw new DataValidationError(fileName, toDataIssues(parsed.error));
  const schemes: Scheme[] = parsed.data.schemes;
  return { state: parsed.data.state, schemes };
}
