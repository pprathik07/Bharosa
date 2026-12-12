/**
 * @name conversation.test.ts
 * @functionality The call page's two-person conversation: Bharosa's lines and her words in order, her words updating live, typed answers too, capped in memory (D78).
 * @layer test
 * @see src/app/call/conversation.ts, docs/decisions.md D78
 */
import { describe, expect, it } from 'vitest';
import { EMPTY_CONVERSATION, MAX_ENTRIES, withBharosaLines, withCallerWords, withTyped } from '../../src/app/call/conversation';

const said = (lines: string[]) => lines.map((text) => ({ text, lang: 'en' as const }));
const view = (c: { entries: readonly { speaker: string; text: string; final: boolean }[] }): string[] =>
  c.entries.map((e) => `${e.speaker}${e.final ? '' : '~'}: ${e.text}`);

describe('conversation (D78)', () => {
  it('alternates Bharosa and her in the order they spoke', () => {
    let c = withBharosaLines(EMPTY_CONVERSATION, said(['Hello.', 'How old are you?']));
    c = withCallerWords(c, { segmentId: 's1', final: false }, 'I am');
    c = withCallerWords(c, { segmentId: 's1', final: true }, 'I am 50');
    c = withBharosaLines(c, said(['What is your marital status?']));
    expect(view(c)).toEqual(['bharosa: Hello.', 'bharosa: How old are you?', 'caller: I am 50', 'bharosa: What is your marital status?']);
  });

  it('shows her words as they grow, in place, even after Bharosa has answered', () => {
    let c = withCallerWords(EMPTY_CONVERSATION, { segmentId: 's1', final: false }, 'two');
    c = withBharosaLines(c, said(['Sorry?']));
    c = withCallerWords(c, { segmentId: 's1', final: false }, 'two children');
    expect(view(c)).toEqual(['caller~: two children', 'bharosa: Sorry?']);
  });

  it('a new segment that repeats her last words and goes on replaces them, so nothing shows twice', () => {
    let c = withCallerWords(EMPTY_CONVERSATION, { segmentId: 's1', final: true }, 'I have it');
    c = withCallerWords(c, { segmentId: 's2', final: true }, 'I have it. I have the ration card.');
    expect(view(c)).toEqual(['caller: I have it. I have the ration card.']);
    c = withCallerWords(c, { segmentId: 's2', final: true }, 'I have it. I have the ration card');
    expect(view(c)).toEqual(['caller: I have it. I have the ration card']);
    // After Bharosa speaks, the same words again are a new turn.
    c = withBharosaLines(c, said(['Sorry?']));
    c = withCallerWords(c, { segmentId: 's3', final: true }, 'I have it. I have the ration card.');
    expect(view(c)).toHaveLength(3);
  });

  it('a late interim never overwrites the final words', () => {
    let c = withCallerWords(EMPTY_CONVERSATION, { segmentId: 's1', final: true }, 'I am thirty five');
    c = withCallerWords(c, { segmentId: 's1', final: false }, 'I am thirty');
    expect(view(c)).toEqual(['caller: I am thirty five']);
  });

  it('typed answers are hers; blank text changes nothing', () => {
    const c = withTyped(EMPTY_CONVERSATION, 'married');
    expect(c.entries[0]).toMatchObject({ speaker: 'caller', text: 'married', final: true });
    expect(withTyped(c, '  ')).toBe(c);
    expect(withCallerWords(c, { segmentId: 'x', final: false }, ' ')).toBe(c);
    expect(withBharosaLines(c, [])).toBe(c);
  });

  it('keeps only the latest entries, in memory', () => {
    let c = EMPTY_CONVERSATION;
    for (let i = 0; i < MAX_ENTRIES + 5; i += 1) c = withTyped(c, `answer ${String(i)}`);
    expect(c.entries).toHaveLength(MAX_ENTRIES);
    expect(c.entries.at(-1)?.text).toBe(`answer ${String(MAX_ENTRIES + 4)}`);
    expect(new Set(c.entries.map((e) => e.id)).size).toBe(MAX_ENTRIES);
  });
});
