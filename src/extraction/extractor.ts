/**
 * @name extractor.ts
 * @functionality Extractor interfaces and the strict schema any outside (model) extraction must pass.
 * @layer extraction (pure)
 * @see docs/data-model.md §6
 */
import { z } from 'zod';
import type { ExtractedFacts, Lang } from '../domain/types';

export interface ExtractionResult {
  facts: ExtractedFacts;
  schemeKeywordFound: boolean;
  lang: Lang;
}

export interface Extractor {
  extract(text: string, hintLang: Lang): ExtractionResult;
}

export interface AsyncExtractor {
  extractAsync(text: string, hintLang: Lang, signal: AbortSignal): Promise<ExtractionResult>;
}

export const MAX_CHILDREN = 20;
export const MAX_CHILD_AGE = 60;
/** Her own age: 0 cannot be a caller's age, unlike a child's (D69). */
export const HER_AGE = { min: 1, max: 120 } as const;
export const isHerAge = (age: number): boolean => Number.isInteger(age) && age >= HER_AGE.min && age <= HER_AGE.max;

const ChildrenSchema = z
  .object({
    count: z.number().int().min(0).max(MAX_CHILDREN),
    ages: z.array(z.number().int().min(0).max(MAX_CHILD_AGE)).max(MAX_CHILDREN),
  })
  .strict()
  .refine((c) => c.ages.length <= c.count, { message: 'more ages than children' });

// Validates any extraction that comes from outside the app (a model): strict keys, ranges, labels only.
export const ExtractionResultSchema = z
  .object({
    facts: z
      .object({
        age: z.number().int().min(HER_AGE.min).max(HER_AGE.max),
        maritalStatus: z.enum(['widowed', 'married', 'separated', 'divorced', 'single']),
        children: ChildrenSchema,
        landAcres: z.number().min(0).max(10000),
        monthlyIncome: z.number().int().min(0).max(10000000),
        rationCard: z.boolean(),
        occupation: z.string().regex(/^[a-z_]{1,40}$/),
      })
      .partial()
      .strict(),
    schemeKeywordFound: z.boolean(),
    lang: z.enum(['te', 'hi', 'en']),
  })
  .strict();
