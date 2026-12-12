/**
 * @name session.ts
 * @functionality Helpers that play scripted sessions through the reducer and the SimulatedInput port.
 * @layer testcases
 * @see docs/testing.md §2
 */
import { SimulatedInput } from '../adapters/simulatedInput';
import type { Effect } from '../conversation/effects';
import type { SessionEvent } from '../conversation/events';
import type { MachineContext, Transition } from '../conversation/machine';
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

export type Channel = MachineContext['channel'];

export function machineContext(channel: Channel = 'web'): MachineContext {
  const { schemes, lexicon } = caseContext();
  return { schemes, lexicon, extractor: new RuleBasedExtractor(lexicon), phrase, channel };
}

export function typed(text: string): SessionEvent {
  return { type: 'USER_TRANSCRIPT', transcript: { text, confidence: null, lang: null, channel: 'typed' } };
}

export function spoken(text: string, confidence: number | null = 0.9): SessionEvent {
  return { type: 'USER_TRANSCRIPT', transcript: { text, confidence, lang: null, channel: 'speech' } };
}

/**
 * One channel's way to play scripted sessions. It keeps every state the script reached, so the same
 * case can be played on the web and on the call and compared step by step (D56, D64).
 */
export class SessionKit {
  readonly ctx: MachineContext;
  readonly reached: SessionState[] = [];

  constructor(readonly channel: Channel = 'web') {
    this.ctx = machineContext(channel);
  }

  step(state: SessionState, event: SessionEvent): Transition {
    const next = reduce(state, event, this.ctx);
    this.reached.push(next.state);
    return next;
  }

  play(events: readonly SessionEvent[], start: SessionState = initialState('en')): Run {
    let state = start;
    const turns: Effect[][] = [];
    for (const event of events) {
      const next = this.step(state, event);
      state = next.state;
      turns.push(next.effects);
    }
    return { state, turns };
  }

  startedWith(...texts: string[]): Run {
    return this.play([{ type: 'SESSION_START' }, ...texts.map(typed)]);
  }

  /** Drives the machine through the SpeechInput port, the same path the browser microphone uses. */
  throughInput(texts: readonly string[], inputChannel: Transcript['channel']): Run {
    const input = new SimulatedInput();
    let state = initialState('en');
    const turns: Effect[][] = [];
    const apply = (event: SessionEvent): void => {
      const next = this.step(state, event);
      state = next.state;
      turns.push(next.effects);
    };
    input.onTranscript((transcript) => {
      apply({ type: 'USER_TRANSCRIPT', transcript });
    });
    apply({ type: 'SESSION_START' });
    input.start('en');
    for (const text of texts) input.say(text, inputChannel === 'speech' ? 0.9 : null, inputChannel);
    input.stop();
    return { state, turns };
  }
}

export function play(events: readonly SessionEvent[], start: SessionState = initialState('en')): Run {
  return new SessionKit().play(events, start);
}

export function startedWith(...texts: string[]): Run {
  return new SessionKit().startedWith(...texts);
}

export function playThroughSimulatedInput(texts: readonly string[], channel: Transcript['channel']): Run {
  return new SessionKit().throughInput(texts, channel);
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
