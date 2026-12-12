/**
 * @name clips.test.ts
 * @functionality Pre-made clips: only fixed lines, hash tied to the exact text, all-or-nothing per turn, and the adapter never plays half a turn.
 * @layer tests
 * @see docs/clips.md, docs/decisions.md D48
 */
import { describe, expect, it } from 'vitest';
import { ClipSpeechOutput } from '../../src/adapters/clipSpeechOutput';
import type { ClipPlayer, FetchFn } from '../../src/adapters/cloudSpeechOutput';
import type { ClipEntry, ClipManifest } from '../../src/conversation/clips';
import { CLIP_KEYS, clipsForTurn, clipTextHash, EMPTY_MANIFEST, readClipManifest } from '../../src/conversation/clips';
import { phrase } from '../../src/conversation/phrases';
import type { PhraseKey, SpokenLine } from '../../src/domain/outputs';
import manifestJson from '../../public/clips/manifest.json';

const line = (key: PhraseKey): SpokenLine => phrase(key, 'te');
const entry = (key: PhraseKey, approved = true, text = line(key).text): ClipEntry => ({
  key,
  lang: 'te',
  file: `te/${key}.wav`,
  textHash: clipTextHash(text),
  source: 'human',
  approved,
});

describe('clip rules', () => {
  it('every clip key has no parameters in any language', () => {
    for (const key of CLIP_KEYS) {
      for (const lang of ['te', 'hi', 'en'] as const) expect(phrase(key, lang).text, `${lang}.${key}`).not.toMatch(/\{\w+\}/);
    }
  });

  it('the hash is stable and changes with the text', () => {
    expect(clipTextHash('నమస్కారం')).toBe(clipTextHash('నమస్కారం'));
    expect(clipTextHash('నమస్కారం')).not.toBe(clipTextHash('నమస్కారం.'));
    expect(clipTextHash('')).toMatch(/^fnv1a-[0-9a-f]{8}$/);
  });

  it('plays a turn only when every line has an approved clip with the current text', () => {
    const manifest: ClipManifest = { clips: [entry('greeting'), entry('ask_age')] };
    expect(clipsForTurn([line('greeting'), line('ask_age')], manifest)?.map((c) => c.key)).toEqual(['greeting', 'ask_age']);
    expect(clipsForTurn([line('greeting'), line('goodbye')], manifest)).toBeNull();
    expect(clipsForTurn([], manifest)).toBeNull();
  });

  it('an unapproved or stale clip is never played', () => {
    expect(clipsForTurn([line('greeting')], { clips: [entry('greeting', false)] })).toBeNull();
    expect(clipsForTurn([line('greeting')], { clips: [entry('greeting', true, 'old wording')] })).toBeNull();
  });

  it('a line with a number or a name is never clipped', () => {
    const readback = phrase('readback_line', 'te', { factName: 'వయసు', value: '40' });
    const manifest: ClipManifest = { clips: [{ ...entry('greeting'), key: 'readback_line', textHash: clipTextHash(readback.text) }] };
    expect(clipsForTurn([readback], manifest)).toBeNull();
  });

  it('a broken manifest means no clips, and the shipped manifest is valid and empty', () => {
    expect(readClipManifest({ clips: [{ key: 'greeting' }] })).toEqual(EMPTY_MANIFEST);
    expect(readClipManifest(null)).toEqual(EMPTY_MANIFEST);
    expect(readClipManifest({ clips: [{ ...entry('greeting'), file: '../secret.wav' }] })).toEqual(EMPTY_MANIFEST);
    expect(readClipManifest(manifestJson).clips).toEqual([]);
  });
});

class FakePlayer implements ClipPlayer {
  played = 0;
  play(): Promise<void> {
    this.played += 1;
    return Promise.resolve();
  }
  stop(): void {}
}

const fetchFrom =
  (files: Record<string, boolean>): FetchFn =>
  (url) =>
    Promise.resolve(files[url] === true ? new Response(new Blob(['x'], { type: 'audio/wav' })) : new Response(null, { status: 404 }));

describe('ClipSpeechOutput', () => {
  it('plays every clip when all files arrive', async () => {
    const player = new FakePlayer();
    const out = new ClipSpeechOutput(player, fetchFrom({ '/clips/te/a.wav': true, '/clips/te/b.wav': true }));
    expect(await out.playAll(['te/a.wav', 'te/b.wav'], () => true)).toBe(true);
    expect(player.played).toBe(2);
  });

  it('plays nothing when any file is missing, so the next voice speaks the whole turn', async () => {
    const player = new FakePlayer();
    const out = new ClipSpeechOutput(player, fetchFrom({ '/clips/te/a.wav': true }));
    expect(await out.playAll(['te/a.wav', 'te/b.wav'], () => true)).toBe(false);
    expect(player.played).toBe(0);
  });

  it('a missing manifest reads as null', async () => {
    expect(await new ClipSpeechOutput(new FakePlayer(), fetchFrom({})).loadManifest()).toBeNull();
  });
});
