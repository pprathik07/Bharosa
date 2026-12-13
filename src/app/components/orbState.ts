/**
 * @name orbState.ts
 * @functionality The voice orb's one state and its words, derived from signals the browser session and the call room already have.
 * @layer app (UI)
 * @see docs/decisions.md D72, D109 (2)
 */
import type { PhraseKey, StateName } from '../../domain/outputs';
import type { CallPhase } from '../call/callPhase';
import type { AgentActivity } from '../call/liveSpeech';

export type OrbState = 'listening' | 'thinking' | 'speaking' | 'paused' | 'help' | 'ended';

/** The state, and the words that name it: the orb never relies on colour or motion alone. */
export interface OrbView {
  state: OrbState;
  labelKey: PhraseKey;
}

export interface BrowserSignals {
  stateName: StateName;
  listening: boolean;
  speaking: boolean;
  /** An answer is being read (the reducer, or the optional model on the first sentence). */
  thinking: boolean;
  /** False when the mic is blocked or this browser has none: she types instead. */
  micUsable: boolean;
}

const BROWSER_LABEL: Readonly<Record<OrbState, PhraseKey>> = {
  listening: 'ui_mic_listening',
  thinking: 'ui_thinking',
  speaking: 'ui_speaking',
  paused: 'ui_mic_tap',
  help: 'ui_mic_off',
  ended: 'ui_end_title',
};

function browserState(s: BrowserSignals): OrbState {
  if (s.stateName === 'CLOSED') return 'ended';
  if (s.thinking) return 'thinking';
  // Bharosa still speaks to a caller who types, so speaking wins over a blocked mic.
  if (s.speaking) return 'speaking';
  if (s.listening) return 'listening';
  return s.micUsable ? 'paused' : 'help';
}

export function browserOrb(signals: BrowserSignals): OrbView {
  const state = browserState(signals);
  return { state, labelKey: BROWSER_LABEL[state] };
}

export interface CallSignals {
  phase: CallPhase;
  agent: AgentActivity;
  micOn: boolean;
}

export function callOrb({ phase, agent, micOn }: CallSignals): OrbView {
  switch (phase) {
    case 'idle':
      return { state: 'paused', labelKey: 'ui_call_start' };
    case 'connecting':
      return { state: 'thinking', labelKey: 'ui_call_connecting' };
    case 'ended':
      return { state: 'ended', labelKey: 'ui_call_ended' };
    case 'dropped':
    case 'no_agent':
    case 'error':
    case 'unavailable':
      return { state: 'help', labelKey: 'ui_call_back' };
    case 'live':
      if (agent === 'speaking') return { state: 'speaking', labelKey: 'ui_call_agent_speaking' };
      if (agent === 'thinking') return { state: 'thinking', labelKey: 'ui_thinking' };
      if (!micOn) return { state: 'help', labelKey: 'ui_mic_off' };
      return { state: 'listening', labelKey: 'ui_call_agent_listening' };
  }
}
