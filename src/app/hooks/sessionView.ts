/**
 * @name sessionView.ts
 * @functionality What the call screen shows: the SessionView shape, transcript entries, demo state and the empty start view.
 * @layer app (UI)
 * @see docs/system-design.md §2
 */
import type { FactsTableRow, ResultCard, SmsPreview, SpokenLine, StateName } from '../../domain/outputs';
import type { FactKey, Lang } from '../../domain/types';
import type { DemoPathId } from '../../i18n/samples';
import type { LogEvent } from '../../ports/logger';

export interface TranscriptEntry {
  id: number;
  who: 'agent' | 'user';
  text: string;
  lang: Lang;
}

/** The answer she just gave, echoed back large so a wrong value is caught at once. */
export interface Echo {
  fact: FactKey;
  quote: string;
}

const TAKING_ANSWERS: readonly StateName[] = ['CONFIRM_FACT', 'READBACK'];

/** The echo lives only while answers are being taken; on results its "Say again" would be stale (D89). */
export function nextEcho(previous: Echo | null, confirmed: Echo | null, reopened: boolean, state: StateName): Echo | null {
  if (reopened || !TAKING_ANSWERS.includes(state)) return null;
  return confirmed ?? previous;
}

export interface DemoState {
  path: DemoPathId | null;
  step: number;
  micBlocked: boolean;
}

export interface SessionView {
  lang: Lang;
  stateName: StateName;
  currentFact: FactKey | null;
  skipped: readonly FactKey[];
  /** What Bharosa said in the latest turn: shown large as the current prompt. */
  prompt: SpokenLine[];
  echo: Echo | null;
  entries: TranscriptEntry[];
  rows: FactsTableRow[];
  cards: ResultCard[];
  sms: SmsPreview | null;
  inputHelp: boolean;
  micBlocked: boolean;
  listening: boolean;
  /** Words recognised so far while she speaks, shown live under the mic. */
  interim: string;
  speaking: boolean;
  /** Her answer has arrived and is being read; the orb shows Bharosa at work until the reply (D109 (2)). */
  thinking: boolean;
  fallbackUsed: boolean;
  /** The last turn hit an internal error; the screen says so instead of going silent. */
  failed: boolean;
  logs: readonly LogEvent[];
  demo: DemoState;
}

export function emptyView(lang: Lang, demo: DemoState): SessionView {
  return {
    lang,
    stateName: 'GREETING',
    currentFact: null,
    skipped: [],
    prompt: [],
    echo: null,
    entries: [],
    rows: [],
    cards: [],
    sms: null,
    inputHelp: false,
    micBlocked: demo.micBlocked,
    listening: false,
    interim: '',
    speaking: false,
    thinking: false,
    fallbackUsed: false,
    failed: false,
    logs: [],
    demo: { ...demo, step: 0 },
  };
}
