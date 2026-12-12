/**
 * @name sessions.ts
 * @functionality In-memory call sessions for the turn service: idle expiry, a cap on live calls, nothing written anywhere.
 * @layer turnservice
 * @see docs/voice-call.md (`/turn` contract), docs/decisions.md D46, D61, AGENTS.md rule 11
 */
import type { CallView } from '../../src/conversation/callContract';
import type { SessionState } from '../../src/conversation/state';

export const SESSION_IDLE_MS = 10 * 60 * 1000;
export const MAX_LIVE_SESSIONS = 20;

export interface CallSession {
  state: SessionState;
  view: Omit<CallView, 'lines' | 'lang' | 'state' | 'currentFact' | 'skipped'>;
  /** Silences in a row outside the read-back; the second one ends the call politely. */
  silences: number;
  lastSeen: number;
}

/**
 * Calls started today, counted in the turn service because it outlives every call (each agent job
 * may run in its own process). A restart resets it; the per-call time cap still holds (D61).
 */
export class DailyCallCount {
  private day = '';
  private count = 0;
  private readonly now: () => number;
  private readonly max: number;

  constructor(now: () => number, max: number) {
    this.now = now;
    this.max = max;
  }

  /** True and counted when another call may start today; false once the day's cap is reached. */
  tryStart(): boolean {
    const today = new Date(this.now()).toISOString().slice(0, 10);
    if (today !== this.day) {
      this.day = today;
      this.count = 0;
    }
    if (this.count >= this.max) return false;
    this.count += 1;
    return true;
  }
}

export class SessionStore {
  private readonly sessions = new Map<string, CallSession>();
  private readonly now: () => number;

  constructor(now: () => number) {
    this.now = now;
  }

  /** Idle calls are dropped before every lookup, so a forgotten call never holds a slot. */
  private sweep(): void {
    const cutoff = this.now() - SESSION_IDLE_MS;
    for (const [id, session] of this.sessions) if (session.lastSeen < cutoff) this.sessions.delete(id);
  }

  get(id: string): CallSession | null {
    this.sweep();
    return this.sessions.get(id) ?? null;
  }

  /** A START for a room that already has a call replaces it; a new call over the cap is refused. */
  create(id: string, state: SessionState): CallSession | null {
    this.sweep();
    if (!this.sessions.has(id) && this.sessions.size >= MAX_LIVE_SESSIONS) return null;
    const session: CallSession = { state, view: { facts: [], results: null, sms: null }, silences: 0, lastSeen: this.now() };
    this.sessions.set(id, session);
    return session;
  }

  touch(session: CallSession): void {
    session.lastSeen = this.now();
  }

  delete(id: string): void {
    this.sessions.delete(id);
  }

  get size(): number {
    this.sweep();
    return this.sessions.size;
  }
}
