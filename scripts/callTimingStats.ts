/**
 * @name callTimingStats.ts
 * @functionality Pure reading of saved turn-service and agent console lines: her turns to the verdict, time to the verdict (when lines carry an ISO time), and the median of the agent's timing numbers. Reads names and numbers only.
 * @layer scripts
 * @see docs/voice-call.md (Timing), docs/decisions.md D63, D87
 */

export interface CallToVerdict {
  turns: number;
  /** Null when the lines carry no time. */
  seconds: number | null;
}

export interface TimingStats {
  calls: CallToVerdict[];
  medianTurns: number | null;
  medianSeconds: number | null;
  /** Median of each agent timing name, in ms. */
  agentMedians: Record<string, number | null>;
}

const AGENT_NAMES = ['stt_final_ms', 'turn_ms', 'tts_first_audio_ms'] as const;
const ISO_PREFIX = /^(\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)\s+(.*)$/;

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[mid] ?? null) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function splitTime(line: string): { at: number | null; body: string } {
  const match = ISO_PREFIX.exec(line.trim());
  if (match === null) return { at: null, body: line.trim() };
  const at = Date.parse(match[1] ?? '');
  return { at: Number.isNaN(at) ? null : at, body: match[2] ?? '' };
}

function parseJson(body: string): Record<string, unknown> | null {
  if (!body.startsWith('{')) return null;
  try {
    const value: unknown = JSON.parse(body);
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function agentNumbers(body: string): Record<string, number> {
  const found: Record<string, number> = {};
  if (!body.includes('timing turn ')) return found;
  for (const name of AGENT_NAMES) {
    const match = new RegExp(`${name}=(\\d+)`).exec(body);
    if (match?.[1] !== undefined) found[name] = Number(match[1]);
  }
  return found;
}

/** One call runs from a START turn to the first state change into RESULTS; a call with no verdict is left out. */
export function readTimingLines(lines: readonly string[]): TimingStats {
  const calls: CallToVerdict[] = [];
  const agent: Record<string, number[]> = Object.fromEntries(AGENT_NAMES.map((n) => [n, []]));
  let open: { turns: number; startedAt: number | null } | null = null;
  for (const line of lines) {
    const { at, body } = splitTime(line);
    for (const [name, value] of Object.entries(agentNumbers(body))) agent[name]?.push(value);
    const entry = parseJson(body);
    if (entry === null) continue;
    if (entry.turn === 'START') open = { turns: 0, startedAt: at };
    else if (entry.turn === 'TRANSCRIPT' && open !== null) open.turns += 1;
    else if (entry.type === 'state_change' && entry.to === 'RESULTS' && open !== null) {
      calls.push({ turns: open.turns, seconds: open.startedAt !== null && at !== null ? (at - open.startedAt) / 1000 : null });
      open = null;
    }
  }
  const timed = calls.flatMap((c) => (c.seconds === null ? [] : [c.seconds]));
  return {
    calls,
    medianTurns: median(calls.map((c) => c.turns)),
    medianSeconds: median(timed),
    agentMedians: Object.fromEntries(AGENT_NAMES.map((n) => [n, median(agent[n] ?? [])])),
  };
}
