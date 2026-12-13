/**
 * @name languageSwitch.test.ts
 * @functionality D58: explicit switch at once, silent switch only on script + 3 words + two turns, Latin never switches silently, ASR junk is unheard, crore and goodbye words.
 * @layer tests
 * @see docs/decisions.md D58
 */
import { describe, expect, it } from 'vitest';
import { isAsrJunk } from '../../src/conversation/asrJunk';
import { parseAnswer } from '../../src/conversation/confirmAnswer';
import { explicitSwitch, silentSwitch } from '../../src/conversation/language';
import { reduce } from '../../src/conversation/machine';
import { isOptOut } from '../../src/conversation/optOut';
import { initialState } from '../../src/conversation/state';
import { machineContext, play, spoken, spokenKeys, startedWith, typed } from '../../src/testcases/session';
import { LEXICON } from '../fixtures/lexicon';

const ctx = machineContext();
const SAMPLE = "My husband passed away last year, I work in people's homes";

describe('explicit switch', () => {
  it.each([
    ['in Telugu please', 'te'],
    ['తెలుగులో మాట్లాడండి', 'te'],
    ['Hindi', 'hi'],
    ['हिंदी में बोलिए', 'hi'],
    ['English lo cheppandi', 'en'],
  ])('"%s" asks for %s', (text, lang) => {
    expect(explicitSwitch(text, LEXICON)).toBe(lang);
  });

  it('an ability statement or a long sentence that only mentions a language is not a request', () => {
    expect(explicitSwitch('I can speak Hindi', LEXICON)).toBeNull();
    expect(explicitSwitch('నాకు హిందీ వస్తుంది', LEXICON)).toBeNull();
    expect(explicitSwitch('मुझे तेलुगु आती है', LEXICON)).toBeNull();
    expect(explicitSwitch('my husband taught Hindi at the school for many years', LEXICON)).toBeNull();
  });

  it('switches at once and asks the same question again in the new language', () => {
    const asking = startedWith(SAMPLE).state;
    const next = reduce(asking, typed('in Telugu please'), ctx);
    expect(next.state.lang).toBe('te');
    expect(next.state.currentFact).toBe(asking.currentFact);
    const ask = next.effects.find((e) => e.type === 'SPEAK');
    expect(ask?.type === 'SPEAK' ? [ask.line.key, ask.line.lang] : null).toEqual(['ask_age', 'te']);
    expect(next.state.facts).toEqual(asking.facts);
  });
});

describe('silent switch', () => {
  it('needs the new script, three words and two turns running', () => {
    const first = silentSwitch('నా వయసు ముప్పై ఐదు', 'en', null, 0.9, false);
    expect(first).toEqual({ lang: 'en', candidate: { lang: 'te', turns: 1 } });
    expect(silentSwitch('నాకు భూమి లేదు అండి', 'en', first.candidate, 0.9, false)).toEqual({ lang: 'te', candidate: null });
  });

  it('the first description switches on its own', () => {
    expect(silentSwitch('మా ఆయన చనిపోయారు, ఇద్దరు పిల్లలు', 'en', null, 0.9, true).lang).toBe('te');
  });

  it('short fragments, low confidence and Latin-only text never switch', () => {
    expect(silentSwitch('అవును', 'en', null, 0.9, true).lang).toBe('en');
    expect(silentSwitch('నా వయసు ముప్పై ఐదు', 'en', null, 0.5, true).lang).toBe('en');
    expect(silentSwitch('meri umar 38 saal hai', 'hi', null, 0.9, true).lang).toBe('hi');
  });

  it('a Hinglish call stays Hindi', () => {
    const run = play([{ type: 'SESSION_START' }, typed('mere pati nahi rahe, meri umar 40 saal hai'), typed('vidhwa')], initialState('hi'));
    expect(run.state.lang).toBe('hi');
  });
});

describe('ASR junk on the speech channel', () => {
  it.each(['', '.', 'hmm', 'uh um', 'ಹೌದು ಸರಿ'])('"%s" is junk', (text) => {
    expect(isAsrJunk(text, LEXICON)).toBe(true);
  });

  it.each(['3', '35', 'అవును', 'no land'])('"%s" is not junk', (text) => {
    expect(isAsrJunk(text, LEXICON)).toBe(false);
  });

  it('spoken junk is an unheard turn, not a failed answer; typed text is never junk', () => {
    const asking = startedWith(SAMPLE).state;
    expect(spokenKeys(reduce(asking, spoken('hmm'), ctx).effects)).toContain('low_confidence');
    expect(spokenKeys(reduce(asking, typed('hmm'), ctx).effects)).not.toContain('low_confidence');
  });
});

describe('numbers and goodbye words', () => {
  it('crore and the mis-heard forms of velu', () => {
    expect(parseAnswer('monthlyIncome', '15 velocity', LEXICON)).toEqual({ kind: 'value', fact: 'monthlyIncome', value: 15000 });
    // Crore is an income word; as land it is refused and asked again (D82).
    expect(parseAnswer('monthlyIncome', 'one crore', LEXICON)).toMatchObject({ kind: 'value', value: 10000000 });
    expect(parseAnswer('landAcres', 'one crore', LEXICON)).toEqual({ kind: 'invalid' });
  });

  it.each(['bye', 'cut the call', 'ఫోన్ పెట్టేయండి', 'फ़ोन रख दो', 'call band karo'])('"%s" ends the call', (text) => {
    expect(isOptOut(text, LEXICON)).toBe(true);
  });

  it.each(['ok', 'సరే', 'हाँ', "don't cut the call"])('"%s" does not', (text) => {
    expect(isOptOut(text, LEXICON)).toBe(false);
  });
});
