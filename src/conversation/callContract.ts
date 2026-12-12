/**
 * @name callContract.ts
 * @functionality The `/turn` contract between the call agent and the turn service, validated with zod in both directions.
 * @layer conversation (pure)
 * @see docs/voice-call.md (`/turn` contract), docs/decisions.md D46, D61
 */
import { z } from 'zod';
import type { FactsTableRow, PhraseKey, ResultCard, SmsPreview, StateName } from '../domain/outputs';
import { PHRASE_KEYS, STATE_NAMES } from '../domain/outputs';
import type { FactKey, Lang } from '../domain/types';
import { FACT_KEYS, LANGS } from '../domain/types';

/** A transcript longer than this is not one spoken turn; it is rejected, never cut. */
export const MAX_TURN_TEXT = 1000;

const isLang = (value: unknown): value is Lang => LANGS.some((lang) => lang === value);
const isPhraseKey = (value: unknown): value is PhraseKey => PHRASE_KEYS.some((key) => key === value);
const isStateName = (value: unknown): value is StateName => STATE_NAMES.some((name) => name === value);
const isFactKey = (value: unknown): value is FactKey => FACT_KEYS.some((fact) => fact === value);

export const LangSchema = z.custom<Lang>(isLang, 'unknown language');
const FactKeySchema = z.custom<FactKey>(isFactKey, 'unknown fact');

const TurnEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('START') }).strict(),
  z
    .object({
      type: z.literal('TRANSCRIPT'),
      text: z.string().max(MAX_TURN_TEXT),
      // Sarvam gives no transcript confidence, so speech usually sends null (D61).
      confidence: z.number().min(0).max(1).nullable(),
      channel: z.enum(['speech', 'typed']),
    })
    .strict(),
  z.object({ type: z.literal('NO_REPLY') }).strict(),
  // Only the recogniser's failure is a turn: a failed voice is already on the page as text (D61).
  z.object({ type: z.literal('ERROR'), kind: z.literal('stt') }).strict(),
  z.object({ type: z.literal('TIME_UP') }).strict(),
  z.object({ type: z.literal('END') }).strict(),
]);

export const TurnRequestSchema = z
  .object({
    sessionId: z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),
    lang: LangSchema.optional(),
    event: TurnEventSchema,
  })
  .strict();

export type TurnRequest = z.infer<typeof TurnRequestSchema>;
export type TurnEvent = TurnRequest['event'];

const CallLineSchema = z
  .object({
    key: z.custom<PhraseKey>(isPhraseKey, 'unknown phrase key'),
    lang: LangSchema,
    text: z.string(),
    /** `<lang>/<key>.wav` only when an approved clip matches this exact text (D48). */
    clip: z.string().nullable(),
    /** False when the line mixes two Indic scripts: the agent shows it as text and never voices it (D58 (5), D63). */
    speak: z.boolean(),
  })
  .strict();

export type CallLine = z.infer<typeof CallLineSchema>;

const FactsRowSchema = z.custom<FactsTableRow>(
  (value: unknown) => typeof value === 'object' && value !== null && 'fact' in value && isFactKey(value.fact) && 'status' in value,
  'bad facts row',
);
const ResultCardSchema = z.custom<ResultCard>(
  (value: unknown) => typeof value === 'object' && value !== null && 'schemeId' in value && 'outcome' in value && 'matchedRules' in value,
  'bad result card',
);
const SmsSchema = z.custom<SmsPreview>(
  (value: unknown) => typeof value === 'object' && value !== null && 'text' in value && 'sent' in value && value.sent === false,
  'bad sms preview',
);

/** Everything the call page draws, sent on the LiveKit data topic `bharosa.view` (D46). */
export const CallViewSchema = z
  .object({
    lang: LangSchema,
    state: z.custom<StateName>(isStateName, 'unknown state'),
    currentFact: FactKeySchema.nullable(),
    skipped: z.array(FactKeySchema),
    facts: z.array(FactsRowSchema),
    results: z.array(ResultCardSchema).nullable(),
    sms: SmsSchema.nullable(),
    /** This turn's lines, so the page shows Bharosa's words even when speech fails. */
    lines: z.array(CallLineSchema),
  })
  .strict();

export type CallView = z.infer<typeof CallViewSchema>;

export const TurnResponseSchema = z
  .object({
    sessionId: z.string(),
    state: z.custom<StateName>(isStateName, 'unknown state'),
    lines: z.array(CallLineSchema),
    view: CallViewSchema,
    /** Spoken by the agent if `/turn` itself stops answering; already in the call's language (D61). */
    notice: CallLineSchema,
    end: z.boolean(),
  })
  .strict();

export type TurnResponse = z.infer<typeof TurnResponseSchema>;

/** The data topic the agent publishes on and the call page listens to. */
export const VIEW_TOPIC = 'bharosa.view';
/** The data topic the call page sends typed answers on; the agent posts them as typed transcripts (rule 6). */
export const TYPED_TOPIC = 'bharosa.typed';

/** What the agent publishes: the view after each turn, or "the service is down, use the website". */
export const CallMessageSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('view'), view: CallViewSchema }).strict(),
  z.object({ kind: z.literal('unavailable') }).strict(),
]);

export type CallMessage = z.infer<typeof CallMessageSchema>;

/** What the call page sends when she types instead of speaking. */
export const TypedMessageSchema = z.object({ text: z.string().min(1).max(MAX_TURN_TEXT) }).strict();
