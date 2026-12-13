/**
 * @name smoothConversation.test.ts
 * @functionality The owner's smooth-conversation pass: softer re-ask (D93), acknowledgements and read-back sentences (D94), one call line for acknowledgement plus question (D95). A bare yes is still refused, and no acknowledgement holds a value.
 * @layer test
 * @see docs/decisions.md D93, D94, D95
 */
import { describe, expect, it } from 'vitest';
import { parseAnswer } from '../../src/conversation/confirmAnswer';
import { phrase } from '../../src/conversation/phrases';
import { caseContext } from '../../src/testcases/context';
import { FACT_KEYS } from '../../src/domain/types';
import { ACK_KEYS, ACK_LANGS, smoothEffects } from '../../src/conversation/smoothLines';
import { mergeAcknowledgements } from '../../server/turn/callLines';
import type { CallLine } from '../../src/conversation/callContract';
import { EMPTY_MANIFEST } from '../../src/conversation/clips';
import { callContext } from '../../server/turn/context';
import { handleTurn } from '../../server/turn/engine';
import type { TurnDeps } from '../../server/turn/engine';
import { DailyCallCount, SessionStore } from '../../server/turn/sessions';
import { reduce } from '../../src/conversation/machine';
import { machineContext, startedWith, typed } from '../../src/testcases/session';

const { lexicon } = caseContext();

describe('softer re-ask (D93)', () => {
  it('English asks for the answer itself, gently, naming no fact', () => {
    expect(phrase('reask_value', 'en').text).toBe('Just the answer itself, please.');
  });

  it('a bare yes, ok or haan is still refused at every question (N2)', () => {
    for (const fact of FACT_KEYS) for (const reply of ['yes', 'ok', 'haan', 'అవును', 'हाँ']) expect(parseAnswer(fact, reply, lexicon).kind, `${fact} ${reply}`).toBe('invalid');
  });
});

const spoken = (effects: ReturnType<typeof smoothEffects>): string[] => effects.flatMap((e) => (e.type === 'SPEAK' ? [e.line.key] : []));
const ctx = machineContext();

describe('acknowledgements (D94)', () => {
  it('a confirmed answer is acknowledged before the next question, rotating by fact', () => {
    const atAge = startedWith("My husband passed away last year, I have two children, I work in people's homes").state;
    const age = reduce(atAge, typed('35'), ctx);
    expect(spoken(smoothEffects(age.effects, ctx.phrase, 'en'))).toEqual(['ack_thanks', 'ask_maritalStatus']);
    const marital = reduce(age.state, typed('widowed'), ctx);
    expect(spoken(smoothEffects(marital.effects, ctx.phrase, 'en'))).toEqual(['ack_got_it', 'ask_children']);
  });

  it('no acknowledgement for a bare yes, a re-ask or a skip', () => {
    const atAge = startedWith("My husband passed away last year, I have two children, I work in people's homes").state;
    for (const reply of ['yes', 'purple banana', "I don't know"]) {
      expect(spoken(smoothEffects(reduce(atAge, typed(reply), ctx).effects, ctx.phrase, 'en')).some((k) => k.startsWith('ack_')), reply).toBe(false);
    }
  });

  it('no acknowledgement holds a value, and Telugu and Hindi wait for the owner', () => {
    for (const key of ACK_KEYS) for (const lang of ['en', 'te', 'hi'] as const) expect(phrase(key, lang).text).not.toMatch(/[\d{}]/);
    expect(ACK_LANGS).toEqual(['en']);
    const atAge = startedWith("My husband passed away last year, I have two children, I work in people's homes").state;
    const age = reduce(atAge, typed('35'), ctx);
    expect(spoken(smoothEffects(age.effects, ctx.phrase, 'te'))).toEqual(['ask_maritalStatus']);
  });
});

describe('read-back sentences (D94)', () => {
  it('each fact reads as a sentence; correction by value still works', () => {
    const atReadback = startedWith("My husband passed away last year, I have two children, I work in people's homes", '39', 'widowed', 'two children aged 10 and 8', '2 acres', '6000', 'I have a ration card').state;
    expect(atReadback.state).toBe('READBACK');
    const before = startedWith("My husband passed away last year, I have two children, I work in people's homes", '39', 'widowed', 'two children aged 10 and 8', '2 acres', '6000');
    const all = smoothEffects(reduce(before.state, typed('I have a ration card'), ctx).effects, ctx.phrase, 'en').flatMap((e) => (e.type === 'SPEAK' ? [e.line.text] : []));
    expect(all.slice(0, 2)).toEqual(['Okay.', 'Here is what I noted.']);
    expect(all).toEqual(expect.arrayContaining(['You are 39 years old.', 'You are widowed.', 'Your children: 2 (ages 10, 8).', 'You own 2 acres of land.', 'You earn ₹6,000 a month.', 'Ration card: has a ration card.']));
    const corrected = reduce(atReadback, typed('age 40'), ctx);
    expect(corrected.state.facts.age).toMatchObject({ status: 'confirmed', value: 40 });
  });
});

describe('one call line for acknowledgement and question (D95)', () => {
  const line = (key: string, text: string, clip: string | null = null): CallLine => ({ key, lang: 'en', text, clip, speak: true }) as CallLine;

  it('joins an acknowledgement with the question after it', () => {
    expect(mergeAcknowledgements([line('ack_thanks', 'Thank you.'), line('ask_age', 'How old are you?')])).toEqual([line('ask_age', 'Thank you. How old are you?')]);
  });

  it('keeps them apart when the question has a recorded clip, and leaves other lines alone', () => {
    const clipped = [line('ack_thanks', 'Thank you.'), line('ask_age', 'How old are you?', 'en/ask_age.wav')];
    expect(mergeAcknowledgements(clipped)).toEqual(clipped);
    const plain = [line('reask_value', 'Just the answer itself, please.'), line('ask_age', 'How old are you?')];
    expect(mergeAcknowledgements(plain)).toEqual(plain);
    expect(mergeAcknowledgements([line('ack_okay', 'Okay.'), line('readback_intro', 'Here is what I noted.')])).toEqual([line('readback_intro', 'Okay. Here is what I noted.')]);
  });

  it('through the real turn service: the answer then one line', () => {
    const now = (): number => 0;
    const deps: TurnDeps = { store: new SessionStore(now), daily: new DailyCallCount(now, 9), ctx: callContext(), clips: EMPTY_MANIFEST, defaultLang: 'en', log: () => undefined };
    handleTurn({ sessionId: 's', lang: 'en', event: { type: 'START' } }, deps);
    handleTurn({ sessionId: 's', event: { type: 'TRANSCRIPT', text: "My husband passed away last year, I have two children, I work in people's homes", confidence: null, channel: 'typed' } }, deps);
    const out = handleTurn({ sessionId: 's', event: { type: 'TRANSCRIPT', text: '35', confidence: null, channel: 'typed' } }, deps);
    if (out.status !== 200) throw new Error('turn failed');
    expect(out.body.lines.map((l) => [l.key, l.text])).toEqual([['ask_maritalStatus', 'Thank you. What is your marital status? Say it in your own words.']]);
  });
});
