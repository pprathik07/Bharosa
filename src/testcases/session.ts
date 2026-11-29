/**
 * @name session.ts
 * @functionality Helpers that play scripted sessions through the reducer and the SimulatedInput port.
 * @layer testcases
 * @see docs/testing.md §2
 */
import { SimulatedInput } from '../adapters/simulatedInput';
import type { Effect } from '../conversation/effects';
import type { SessionEvent } from '../conversation/events';
import type { MachineContext } from '../conversation/machine';
import { reduce } from '../conversation/machine';
import { phrase } from '../conversation/phrases';
import type { SessionState } from '../conversation/state';
import { initialState } from '../conversation/state';
import { RuleBasedExtractor } from '../extraction/ruleBasedExtractor';
import type { Transcript } from '../ports/speechInput';
import { caseContext } from './context';

export interface Run {
  state: SessionState;
  /** Effects of every turn, in order. */
  turns: Effect[][];
}

export function machineContext(): MachineContext {
  const { schemes, lexicon } = caseContext();
  return { schemes, lexicon, extractor: new RuleBasedExtractor(lexicon), phrase };
}

export function typed(text: string): SessionEvent {
  return { type: 'USER_TRANSCRIPT', transcript: { text, confidence: null, lang: null, channel: 'typed' } };
}

export function spoken(text: string, confidence: number | null = 0.9): SessionEvent {
  return { type: 'USER_TRANSCRIPT', transcript: { text, confidence, lang: null, channel: 'speech' } };
}

export function play(events: readonly SessionEvent[], start: SessionState = initialState('en')): Run {
  const ctx = machineContext();
  let state = start;
  const turns: Effect[][] = [];
  for (const event of events) {
    const next = reduce(state, event, ctx);
    state = next.state;
    turns.push(next.effects);
  }
  return { state, turns };
}

export function startedWith(...texts: string[]): Run {
  return play([{ type: 'SESSION_START' }, ...texts.map(typed)]);
}

/** Drives the machine through the SpeechInput port, the same path the browser microphone uses. */
export function playThroughSimulatedInput(texts: readonly string[], channel: Transcript['channel']): Run {
  const ctx = machineContext();
  const input = new SimulatedInput();
  let state = initialState('en');
  const turns: Effect[][] = [];
  const apply = (event: SessionEvent): void => {
    const next = reduce(state, event, ctx);
    state = next.state;
    turns.push(next.effects);
  };
  input.onTranscript((transcript) => {
    apply({ type: 'USER_TRANSCRIPT', transcript });
  });
  apply({ type: 'SESSION_START' });
  input.start('en');
  for (const text of texts) input.say(text, channel === 'speech' ? 0.9 : null, channel);
  input.stop();
  return { state, turns };
}

export function spokenKeys(effects: readonly Effect[]): string[] {
  return effects.flatMap((e) => (e.type === 'SPEAK' ? [e.line.key] : []));
}

export function lastTurn(run: Run): Effect[] {
  return run.turns[run.turns.length - 1] ?? [];
}

export function allEffects(run: Run): Effect[] {
  return run.turns.flat();
}
