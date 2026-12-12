/**
 * @name conversation.ts
 * @functionality The call as a two-person conversation: Bharosa's lines and her words (spoken or typed) in the order they came, her words updating live. Memory only.
 * @layer app (UI)
 * @see docs/voice-call.md (Call page), docs/decisions.md D78
 */
import type { Lang } from '../../domain/types';
import type { Segment } from './liveSpeech';

/** Enough for a whole call on screen; older entries drop off. Never stored, never logged (rule 11, N8). */
export const MAX_ENTRIES = 40;

export type Speaker = 'bharosa' | 'caller';

export interface ConversationEntry {
  id: string;
  speaker: Speaker;
  text: string;
  /** Bharosa's line's language; null for her words, which the page shows as heard. */
  lang: Lang | null;
  /** False while the recogniser is still hearing this part of her turn. */
  final: boolean;
}

export interface Conversation {
  entries: readonly ConversationEntry[];
  /** Counts every entry ever added, so ids stay unique after old entries drop off. */
  added: number;
}

export const EMPTY_CONVERSATION: Conversation = { entries: [], added: 0 };

function append(conversation: Conversation, entries: readonly Omit<ConversationEntry, 'id'>[]): Conversation {
  if (entries.length === 0) return conversation;
  const numbered = entries.map((entry, i) => ({ ...entry, id: `${entry.speaker}-${String(conversation.added + i)}` }));
  return { entries: [...conversation.entries, ...numbered].slice(-MAX_ENTRIES), added: conversation.added + entries.length };
}

export function withBharosaLines(conversation: Conversation, lines: readonly { text: string; lang: Lang }[]): Conversation {
  return append(
    conversation,
    lines.filter((line) => line.text.trim() !== '').map((line) => ({ speaker: 'bharosa', text: line.text, lang: line.lang, final: true })),
  );
}

/** A segment's words replace its earlier words where they stand; a late interim never undoes the final text. */
export function withCallerWords(conversation: Conversation, segment: Segment, text: string): Conversation {
  const words = text.trim();
  if (words === '') return conversation;
  const id = `heard-${segment.segmentId}`;
  const at = conversation.entries.findIndex((entry) => entry.id === id);
  if (at === -1) {
    const entry: ConversationEntry = { id, speaker: 'caller', text: words, lang: null, final: segment.final };
    const last = conversation.entries.at(-1);
    // The recogniser may start a new segment that repeats her last words and goes on: show it once.
    if (last !== undefined && last.id.startsWith('heard-') && words.startsWith(last.text)) {
      return { ...conversation, entries: [...conversation.entries.slice(0, -1), entry] };
    }
    return { entries: [...conversation.entries, entry].slice(-MAX_ENTRIES), added: conversation.added + 1 };
  }
  const old = conversation.entries[at];
  if (old === undefined || (old.final && !segment.final)) return conversation;
  const entries = conversation.entries.map((entry, i) => (i === at ? { ...entry, text: words, final: segment.final } : entry));
  return { ...conversation, entries };
}

export function withTyped(conversation: Conversation, text: string): Conversation {
  const words = text.trim();
  if (words === '') return conversation;
  return append(conversation, [{ speaker: 'caller', text: words, lang: null, final: true }]);
}
