/**
 * @name liveSpeech.test.ts
 * @functionality Who is speaking, and which transcription segment her words belong to, from LiveKit attributes.
 * @layer test
 * @see docs/decisions.md D72, src/app/call/liveSpeech.ts
 */
import { describe, expect, it } from 'vitest';
import { agentIsSpeaking, segmentOf } from '../../src/app/call/liveSpeech';

describe('agentIsSpeaking', () => {
  it('is true only while the agent says it is speaking', () => {
    expect(agentIsSpeaking({ 'lk.agent.state': 'speaking' })).toBe(true);
    expect(agentIsSpeaking({ 'lk.agent.state': 'listening' })).toBe(false);
    expect(agentIsSpeaking({ 'lk.agent.state': 'thinking' })).toBe(false);
    expect(agentIsSpeaking({})).toBe(false);
  });
});

describe('segmentOf', () => {
  it('reads the segment id and whether it is final', () => {
    expect(segmentOf({ 'lk.segment_id': 'SG_1', 'lk.transcription_final': 'true' }, 'stream-1')).toEqual({ segmentId: 'SG_1', final: true });
    expect(segmentOf({ 'lk.segment_id': 'SG_1', 'lk.transcription_final': 'false' }, 'stream-1')).toEqual({ segmentId: 'SG_1', final: false });
  });

  it('falls back to the stream id when the segment has none', () => {
    expect(segmentOf(undefined, 'stream-2')).toEqual({ segmentId: 'stream-2', final: false });
  });
});
