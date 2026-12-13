/**
 * @name cases.ts
 * @functionality The ten required cases as data plus checks; shared by vitest and the /tests page.
 * @layer testcases
 * @see docs/testing.md §3
 */
import { z } from 'zod';
import type { Effect } from '../conversation/effects';
import { phrase } from '../conversation/phrases';
import type { SessionState } from '../conversation/state';
import { initialState } from '../conversation/state';
import { deriveFact, emptyFacts } from '../domain/facts';
import type { ResultCard } from '../domain/outputs';
import type { Facts, SchemeResult } from '../domain/types';
import { FACT_KEYS, HELPLINE_PLACEHOLDER } from '../domain/types';
import { ExtractionResultSchema } from '../extraction/extractor';
import { RuleBasedExtractor } from '../extraction/ruleBasedExtractor';
import type { Check, RequiredCase } from './check';
import { check, outcome } from './check';
import { caseContext } from './context';
import type { Run, SessionKit } from './session';
import { allEffects, lastTurn, spoken, spokenKeys, typed } from './session';

const FixtureSchema = z.array(
  z
    .object({
      text: z.string().min(1),
      lang: z.enum(['te', 'hi', 'en']),
      expectedFacts: ExtractionResultSchema.shape.facts,
      schemeKeywordFound: z.boolean(),
    })
    .strict(),
);

function inputs(): ReturnType<typeof caseContext>['inputs'] {
  return caseContext().inputs;
}

function answersA(income: string): string[] {
  const a = inputs().answers;
  return [inputs().sampleSentence, a.age, a.maritalStatus, a.children, a.landAcres, income, a.rationCard, inputs().answers.readbackOk];
}

function result(state: SessionState, schemeId: string): SchemeResult | null {
  return state.results?.find((r) => r.schemeId === schemeId) ?? null;
}

function lastCards(run: Run): ResultCard[] {
  const shown = allEffects(run).filter((e): e is Extract<Effect, { type: 'SHOW_RESULTS' }> => e.type === 'SHOW_RESULTS');
  return shown[shown.length - 1]?.cards ?? [];
}

function failureLogs(effects: readonly Effect[]): string[] {
  return effects.flatMap((e) => (e.type === 'LOG' && e.event.type === 'failure' ? [e.event.kind] : []));
}

function spokenText(effects: readonly Effect[], key: string): string {
  return effects.flatMap((e) => (e.type === 'SPEAK' && e.line.key === key ? [e.line.text] : [])).join(' ');
}

/** The verdict line on a scheme's result card: it carries the rule and its description (D43). */
function cardHeadline(effects: readonly Effect[], schemeId: string): string {
  return effects.flatMap((e) => (e.type === 'SHOW_RESULTS' ? e.cards.filter((c) => c.schemeId === schemeId).map((c) => c.headline.text) : [])).join(' ');
}

function factStatusAndValue(facts: Facts): unknown {
  return Object.fromEntries(FACT_KEYS.map((k) => [k, { status: facts[k].status, value: facts[k].value }]));
}

const widowQualifies: RequiredCase = {
  id: 'widow_qualifies',
  summary: 'Sample sentence plus five direct answers: widow pension and scholarship qualify, ration card fails R1.',
  run: (kit) => {
    const run = kit.startedWith(...answersA(inputs().answers.monthlyIncome));
    const widow = result(run.state, 'widow_pension');
    return outcome([
      check('widow_pension outcome', 'QUALIFIES', widow?.outcome),
      check('widow_pension rules R1 R2 R3', ['pass', 'pass', 'pass'], widow?.ruleResults.map((r) => r.outcome)),
      check('child_scholarship outcome', 'QUALIFIES', result(run.state, 'child_scholarship')?.outcome),
      check('ration_card outcome', 'DOES_NOT_QUALIFY', result(run.state, 'ration_card')?.outcome),
      check('ration_card failed rules', ['R1'], result(run.state, 'ration_card')?.failedRuleIds),
      check('session moves on to the SMS offer', 'SMS_OFFER', run.state.state),
    ]);
  },
};

const incomeMissingMayQualify: RequiredCase = {
  id: 'income_missing_may_qualify',
  summary: '"I don\'t know" for income gives MAY_QUALIFY, keeps the failed ration card, and asks income once more.',
  run: (kit) => {
    const run = kit.startedWith(...answersA(inputs().answers.dontKnow));
    const last = lastTurn(run);
    const keys = spokenKeys(last);
    return outcome([
      check('widow_pension outcome', 'MAY_QUALIFY', result(run.state, 'widow_pension')?.outcome),
      check('widow_pension missing facts', ['monthlyIncome'], result(run.state, 'widow_pension')?.missingFacts),
      check('ration_card still fails (precedence)', 'DOES_NOT_QUALIFY', result(run.state, 'ration_card')?.outcome),
      check('next spoken line is ask_missing', 'ask_missing', keys[keys.length - 1]),
      check('ask_missing names monthly income', true, spokenText(last, 'ask_missing').includes(phrase('fact_monthlyIncome', 'en').text)),
      check('waiting for income again', ['CONFIRM_FACT', 'monthlyIncome'], [run.state.state, run.state.currentFact]),
      check('no failure counted', [[], 0], [failureLogs(allEffects(run)), run.state.consecutiveFailures]),
    ]);
  },
};

const incomeFailsRule: RequiredCase = {
  id: 'income_fails_rule',
  summary: 'Income 12000 fails widow pension rule R3 (shown with its description); scholarship still qualifies.',
  run: (kit) => {
    const run = kit.startedWith(...answersA(inputs().answers.monthlyIncomeHigh));
    const line = cardHeadline(lastTurn(run), 'widow_pension');
    return outcome([
      check('widow_pension outcome', 'DOES_NOT_QUALIFY', result(run.state, 'widow_pension')?.outcome),
      check('widow_pension failed rules', ['R3'], result(run.state, 'widow_pension')?.failedRuleIds),
      check('result line names R3 and its rule', true, line.includes('R3') && line.includes('Your monthly income is under 10000 rupees')),
      check('child_scholarship outcome', 'QUALIFIES', result(run.state, 'child_scholarship')?.outcome),
    ]);
  },
};

const correctionOverridesHeard: RequiredCase = {
  id: 'correction_overrides_heard',
  summary: 'Heard "two children" is overridden by the direct answer "three children, 12, 9 and 4".',
  run: (kit) => {
    const a = inputs().answers;
    const run = kit.startedWith(inputs().sampleSentence, a.age, a.maritalStatus, a.childrenCorrected);
    const rows = lastTurn(run).flatMap((e) => (e.type === 'SHOW_FACTS' ? e.rows : []));
    const overrides = allEffects(run).filter((e) => e.type === 'LOG' && e.event.type === 'fact_overridden');
    return outcome([
      check('heard children count', 2, run.state.heard.children?.count),
      check('confirmed children', { status: 'confirmed', value: { count: 3, ages: [12, 9, 4] } }, {
        status: run.state.facts.children.status,
        value: run.state.facts.children.value,
      }),
      check('facts table marks the override', true, rows.find((r) => r.fact === 'children')?.overridden),
      check('fact_overridden logged', [{ type: 'LOG', event: { type: 'fact_overridden', fact: 'children' } }], overrides),
      check('hasChildUnder18 derived', { state: 'known', value: true }, deriveFact(run.state.facts, 'hasChildUnder18')),
    ]);
  },
};

const bareYesRejected: RequiredCase = {
  id: 'bare_yes_rejected',
  summary: 'At the ration-card question a bare yes / no / ok (te / hi / en) is rejected and the question is asked again.',
  run: (kit) => {
    const a = inputs().answers;
    const before = kit.startedWith(inputs().sampleSentence, a.age, a.maritalStatus, a.children, a.landAcres, a.monthlyIncome).state;
    const checks: Check[] = [check('reached the ration-card question', ['CONFIRM_FACT', 'rationCard'], [before.state, before.currentFact])];
    for (const reply of inputs().bareReplies) {
      const next = kit.step(before, typed(reply));
      const keys = spokenKeys(next.effects);
      const reask = keys.indexOf('reask_value');
      checks.push(
        check(`'${reply}': still asking ration card`, ['CONFIRM_FACT', 'rationCard'], [next.state.state, next.state.currentFact]),
        check(`'${reply}': reask_value then ask_rationCard`, true, reask >= 0 && keys.indexOf('ask_rationCard') > reask),
        check(`'${reply}': fact not confirmed`, true, next.state.facts.rationCard.status !== 'confirmed'),
        check(`'${reply}': failures +1`, before.consecutiveFailures + 1, next.state.consecutiveFailures),
      );
    }
    return outcome(checks);
  },
};

const twoLowConfidenceOffersHelpline: RequiredCase = {
  id: 'two_low_confidence_offers_helpline',
  summary: 'Two unclear speech turns offer typing and the helpline (on a call without reading the placeholder aloud); a typed answer then works normally.',
  run: (kit) => {
    const confirming = kit.startedWith(inputs().sampleSentence).state;
    const unclear = inputs().lowConfidenceText;
    const run = kit.play([spoken(unclear, 0.3), spoken(unclear, 0.3), typed(inputs().answers.age)], confirming);
    const [first = [], second = []] = run.turns;
    const onCall = kit.channel === 'call';
    const offer = onCall ? 'call_helpline_offer' : 'helpline_offer';
    return outcome([
      check('first turn', ['low_confidence'], spokenKeys(first)),
      check('second turn', ['low_confidence', offer], spokenKeys(second)),
      check(onCall ? 'the call never reads the placeholder aloud' : 'helpline line has the placeholder', !onCall, spokenText(second, offer).includes(HELPLINE_PLACEHOLDER)),
      check('typed input is highlighted', true, second.some((e) => e.type === 'SHOW_INPUT_HELP')),
      check('typed answer accepted afterwards', { status: 'confirmed', value: 35 }, { status: run.state.facts.age.status, value: run.state.facts.age.value }),
    ]);
  },
};

const outOfScopeGetsHelpline: RequiredCase = {
  id: 'out_of_scope_gets_helpline',
  summary: 'An unrelated question gets the out-of-scope reply with the helpline; on a call it goes straight to the first question instead, so a bare "Okay" never loops (D113). Nothing is stored.',
  run: (kit) => {
    const run = kit.startedWith(inputs().outOfScope);
    const last = lastTurn(run);
    const noFacts = check('no facts stored', [emptyFacts(), {}], [run.state.facts, run.state.heard]);
    if (kit.channel === 'call') {
      return outcome([
        check('spoken', ['ask_age'], spokenKeys(last)),
        check('asking the first fact', ['CONFIRM_FACT', 'age'], [run.state.state, run.state.currentFact]),
        check('no failure logged', [], failureLogs(last)),
        noFacts,
      ]);
    }
    return outcome([
      check('spoken', ['out_of_scope'], spokenKeys(last)),
      check('reply has the helpline placeholder', true, spokenText(last, 'out_of_scope').includes(HELPLINE_PLACEHOLDER)),
      check('still describing', 'DESCRIBE', run.state.state),
      check('failure logged', ['out_of_scope'], failureLogs(last)),
      noFacts,
    ]);
  },
};

function statesForOptOut(kit: SessionKit): { name: string; state: SessionState }[] {
  const a = inputs().answers;
  const describing = kit.startedWith().state;
  const confirming = kit.startedWith(inputs().sampleSentence).state;
  const offering = kit.startedWith(...answersA(a.monthlyIncome)).state;
  return [
    { name: 'GREETING', state: initialState('en') },
    { name: 'DESCRIBE', state: describing },
    { name: 'CONFIRM_FACT', state: confirming },
    { name: 'RESULTS', state: { ...offering, state: 'RESULTS' } },
    { name: 'SMS_OFFER', state: offering },
    { name: 'SMS_PREVIEW', state: { ...offering, state: 'SMS_PREVIEW' } },
  ];
}

const optOutClosesAtOnce: RequiredCase = {
  id: 'opt_out_closes_at_once',
  summary: 'Stop words in te / hi / en close the session from every state; "don\'t stop" does not; an unclear "stop" still does.',
  run: (kit) => {
    
    const checks: Check[] = [];
    for (const { name, state } of statesForOptOut(kit)) {
      for (const word of inputs().optOut) {
        const next = kit.step(state, typed(word));
        const after = kit.step(next.state, typed(inputs().answers.age));
        checks.push(
          check(`${name} + '${word}': closed by opt-out`, ['CLOSED', 'opt_out'], [next.state.state, next.state.closedReason]),
          check(`${name} + '${word}': acknowledges and stops listening`, true, spokenKeys(next.effects).includes('opt_out_ack') && next.effects.some((e) => e.type === 'STOP_LISTENING')),
          check(`${name} + '${word}': later events do nothing`, [], after.effects),
        );
      }
    }
    const describing = kit.startedWith().state;
    for (const phraseText of inputs().notOptOut) {
      checks.push(check(`'${phraseText}' does not close`, true, kit.step(describing, typed(phraseText)).state.state !== 'CLOSED'));
    }
    const unclearStop = kit.step(kit.startedWith(inputs().sampleSentence).state, spoken(inputs().optOut[0] ?? '', 0.3));
    checks.push(check('a low-confidence "stop" still closes', 'CLOSED', unclearStop.state.state));
    return outcome(checks);
  },
};

const typedEqualsVoice: RequiredCase = {
  id: 'typed_equals_voice',
  summary: 'The same words spoken (through the speech port) or typed give identical facts, results and result cards.',
  run: (kit) => {
    const texts = answersA(inputs().answers.monthlyIncome);
    const voice = kit.throughInput(texts, 'speech');
    const keyboard = kit.throughInput(texts, 'typed');
    return outcome([
      check('facts (status and value)', factStatusAndValue(voice.state.facts), factStatusAndValue(keyboard.state.facts)),
      check('results', voice.state.results, keyboard.state.results),
      check('result cards', lastCards(voice), lastCards(keyboard)),
      check('both reached results', [true, true], [voice.state.results !== null, keyboard.state.results !== null]),
    ]);
  },
};

const extractorMatchesFixture: RequiredCase = {
  id: 'extractor_matches_fixture',
  summary: 'The rule-based extractor returns exactly the hand-written facts for every fixture sentence (te / en / hi / mixed).',
  run: () => {
    const { lexicon, extractorFixture } = caseContext();
    const entries = FixtureSchema.parse(extractorFixture);
    const extractor = new RuleBasedExtractor(lexicon);
    const checks = entries.flatMap((entry) => {
      const extracted = extractor.extract(entry.text, entry.lang);
      return [
        check(`facts: ${entry.text}`, entry.expectedFacts, extracted.facts),
        check(`schemeKeywordFound: ${entry.text}`, entry.schemeKeywordFound, extracted.schemeKeywordFound),
      ];
    });
    return outcome([check('fixture has at least 8 entries', true, entries.length >= 8), ...checks]);
  },
};

export const REQUIRED_CASES: readonly RequiredCase[] = [
  widowQualifies,
  incomeMissingMayQualify,
  incomeFailsRule,
  correctionOverridesHeard,
  bareYesRejected,
  twoLowConfidenceOffersHelpline,
  outOfScopeGetsHelpline,
  optOutClosesAtOnce,
  typedEqualsVoice,
  extractorMatchesFixture,
];
