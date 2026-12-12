/**
 * @name types.ts
 * @functionality All domain types: facts, schemes, rules, outcomes, and the placeholder constants.
 * @layer domain (pure)
 * @see docs/data-model.md §1-3
 */
export type Lang = 'te' | 'hi' | 'en';

export const LANGS: readonly Lang[] = ['te', 'hi', 'en'];

export type FactKey =
  | 'age'
  | 'maritalStatus'
  | 'children'
  | 'landAcres'
  | 'monthlyIncome'
  | 'rationCard'
  | 'occupation';

export const FACT_KEYS: readonly FactKey[] = [
  'age',
  'maritalStatus',
  'children',
  'landAcres',
  'monthlyIncome',
  'rationCard',
  'occupation',
];

// 'single' means never married. Separated and divorced are their own values: never widowed (D52).
export type MaritalStatus = 'widowed' | 'married' | 'separated' | 'divorced' | 'single';

export const MARITAL_STATUSES: readonly MaritalStatus[] = ['widowed', 'married', 'separated', 'divorced', 'single'];

export interface Children {
  count: number;
  ages: number[];
}

export interface FactValueMap {
  age: number;
  maritalStatus: MaritalStatus;
  children: Children;
  landAcres: number;
  monthlyIncome: number;
  rationCard: boolean;
  occupation: string;
}

export type FactStatus = 'missing' | 'heard' | 'confirmed';
export type FactSource = 'speech' | 'typed' | 'direct_answer';

// A discriminated union makes "value is null iff missing" a compile-time guarantee.
export type Fact<K extends FactKey> =
  | { status: 'missing'; value: null; source: null }
  | { status: 'heard' | 'confirmed'; value: FactValueMap[K]; source: FactSource };

export type Facts = { [K in FactKey]: Fact<K> };

export type ExtractedFacts = Partial<{ [K in FactKey]: FactValueMap[K] }>;

export type DerivedFactKey = 'age' | 'maritalStatus' | 'landAcres' | 'monthlyIncome' | 'rationCard' | 'hasChildUnder18';

export interface DerivedFactValueMap {
  age: number;
  maritalStatus: MaritalStatus;
  landAcres: number;
  monthlyIncome: number;
  rationCard: boolean;
  hasChildUnder18: boolean;
}

export type DerivedFact<K extends DerivedFactKey> = { state: 'known'; value: DerivedFactValueMap[K] } | { state: 'missing' };

export interface Localized {
  en: string;
  te?: string;
  hi?: string;
}

export interface LocalizedList {
  en: string[];
  te?: string[];
  hi?: string[];
}

export type Op = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte';

export interface Condition {
  fact: DerivedFactKey;
  op: Op;
  value: number | string | boolean;
}

export interface Rule {
  id: string;
  description: Localized;
  condition: Condition;
  /** Each rule carries its own provenance, because a single income ceiling can change on its own (D35). */
  status: DataStatus;
  sourceUrl: string;
  lastVerifiedAt: string | null;
}

export type DataStatus = 'SAMPLE' | 'VERIFIED';

export interface Scheme {
  id: string;
  name: Localized;
  status: DataStatus;
  lastChecked: string | null;
  sourceUrl: string;
  rules: Rule[];
  documents: LocalizedList;
  office: Localized;
}

export interface SchemeFile {
  state: string;
  schemes: Scheme[];
}

export type RuleOutcome = 'pass' | 'fail' | 'unknown';
export type SchemeOutcome = 'QUALIFIES' | 'MAY_QUALIFY' | 'DOES_NOT_QUALIFY';

export interface RuleResult {
  ruleId: string;
  outcome: RuleOutcome;
}

export interface SchemeResult {
  schemeId: string;
  outcome: SchemeOutcome;
  ruleResults: RuleResult[];
  failedRuleIds: string[];
  missingFacts: DerivedFactKey[];
}

export const SOURCE_URL_PLACEHOLDER = 'SOURCE-URL-PLACEHOLDER';
export const HELPLINE_PLACEHOLDER = 'HELPLINE-PLACEHOLDER';
