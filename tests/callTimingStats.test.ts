/**
 * @name callTimingStats.test.ts
 * @functionality Turns and time to verdict, and agent timing medians, from saved console lines (D87).
 * @layer test
 * @see scripts/callTimingStats.ts, docs/decisions.md D87
 */
import { describe, expect, it } from 'vitest';
import { median, readTimingLines } from '../scripts/callTimingStats';

const CALL: readonly string[] = [
  '{"turn":"START","status":200,"ms":3}',
  '{"turn":"TRANSCRIPT","status":200,"ms":5}',
  'timing turn stt_final_ms=400 turn_ms=8 tts_first_audio_ms=600',
  '{"turn":"TRANSCRIPT","status":200,"ms":5}',
  'timing turn stt_final_ms=- turn_ms=10 tts_first_audio_ms=700',
  '{"type":"state_change","from":"READBACK","to":"RESULTS"}',
  '{"turn":"TRANSCRIPT","status":200,"ms":5}',
];

describe('call timing stats (D87)', () => {
  it('median of odd, even and empty lists', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it('counts her turns to the verdict, and leaves out a call with no verdict', () => {
    const stats = readTimingLines([...CALL, '{"turn":"START","status":200,"ms":1}', '{"turn":"TRANSCRIPT","status":200,"ms":1}']);
    expect(stats.calls).toEqual([{ turns: 2, seconds: null }]);
    expect(stats.medianTurns).toBe(2);
    expect(stats.medianSeconds).toBeNull();
    expect(stats.agentMedians).toEqual({ stt_final_ms: 400, turn_ms: 9, tts_first_audio_ms: 650 });
  });

  it('time to verdict comes from an ISO time at the start of a line', () => {
    const lines = [
      '2026-12-13T10:00:00.000+05:30 {"turn":"START","status":200,"ms":3}',
      '2026-12-13T10:00:20.000+05:30 {"turn":"TRANSCRIPT","status":200,"ms":5}',
      '2026-12-13T10:01:30.500+05:30 {"type":"state_change","from":"READBACK","to":"RESULTS"}',
    ];
    expect(readTimingLines(lines).calls).toEqual([{ turns: 1, seconds: 90.5 }]);
  });
});
