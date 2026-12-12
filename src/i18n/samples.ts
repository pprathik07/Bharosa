/**
 * @name samples.ts
 * @functionality Try-saying sentences, native language names, and the scripted demo callers.
 * @layer i18n
 * @see docs/conversation-flow.md §11, D33
 */
import type { PhraseKey } from '../domain/outputs';
import type { Lang } from '../domain/types';

export type SampleTag = Lang | 'mixed';

export interface SampleSentence {
  tag: SampleTag;
  text: string;
}

// One-click description sentences (docs/conversation-flow.md §11). Telugu and Hindi are DRAFT (D14).
export const TRY_SAYING: readonly SampleSentence[] = [
  { tag: 'te', text: 'మా ఆయన చనిపోయి ఏడాది అయింది, ఇద్దరు పిల్లలు, ఇళ్లలో పని చేస్తాను' },
  { tag: 'hi', text: 'मेरे पति की मृत्यु हो गई, तीन बच्चे हैं, आठ हजार कमाती हूँ' },
  { tag: 'mixed', text: 'నేను widow, 2 children, income 5000' },
  { tag: 'en', text: "My husband passed away last year, I have two children, I work in people's homes" },
];

/** Each language is always named in its own script so a reader can find it. */
export const LANGUAGE_NAMES: Readonly<Record<Lang, string>> = {
  te: 'తెలుగు',
  hi: 'हिन्दी',
  en: 'English',
};

export interface DemoStep {
  text: string;
  /** Recogniser score to simulate; below 0.6 counts as unclear speech (D7). */
  confidence?: number;
}

export type DemoPathId = 'happy' | 'missing' | 'failed' | 'correction' | 'selfcorrect' | 'readback' | 'lowconf' | 'hindi' | 'hinglish' | 'offtopic';

export interface DemoPath {
  id: DemoPathId;
  label: PhraseKey;
  steps: Readonly<Record<'te' | 'en', readonly DemoStep[]>>;
}

// After the last question Bharosa reads back what it noted (D45); this moves on without a change.
const TE_GO_AHEAD: DemoStep = { text: 'ముందుకు వెళ్ళండి' };
const EN_GO_AHEAD: DemoStep = { text: 'go ahead' };

const TE_SAMPLE: DemoStep = { text: 'మా ఆయన చనిపోయి ఏడాది అయింది, ఇద్దరు పిల్లలు, ఇళ్లలో పని చేస్తాను' };
const EN_SAMPLE: DemoStep = { text: "My husband passed away last year, I have two children, I work in people's homes" };

function answers(lang: 'te' | 'en', income: string, children?: string): DemoStep[] {
  if (lang === 'te') {
    return [
      { text: 'ముప్పై ఐదు' },
      { text: 'వితంతువు' },
      { text: children ?? 'ఇద్దరు, 10, 7' },
      { text: 'భూమి లేదు' },
      { text: income },
      { text: 'నా దగ్గర రేషన్ కార్డు ఉంది' },
      TE_GO_AHEAD,
    ];
  }
  return [{ text: '35' }, { text: 'widowed' }, { text: children ?? 'two children, 10 and 7' }, { text: 'no land' }, { text: income }, { text: 'I have a ration card' }, EN_GO_AHEAD];
}

/** The six answers without the read-back step, for a path that corrects a value at the read-back. */
function answersBeforeReadback(lang: 'te' | 'en', income: string): DemoStep[] {
  return answers(lang, income).slice(0, -1);
}

const HINDI: readonly DemoStep[] = [
  { text: 'मेरे पति की मृत्यु हो गई, तीन बच्चे हैं, आठ हजार कमाती हूँ' },
  { text: '35' },
  { text: 'विधवा' },
  { text: 'तीन बच्चे, 12, 9 और 4' },
  { text: 'कोई ज़मीन नहीं' },
  { text: 'आठ हजार' },
  { text: 'मेरे पास राशन कार्ड है' },
  { text: 'आगे बढ़ो' },
  { text: 'हाँ' },
];

// Romanized Hindi mixed with English, as people type and as an English recogniser writes it.
const HINGLISH: readonly DemoStep[] = [
  { text: 'mere pati nahi rahe, do bachche hain, main gharon mein kaam karti hoon' },
  { text: 'meri umar 35 saal hai' },
  { text: 'vidhwa' },
  { text: 'do bachche, 10 aur 7' },
  { text: 'zameen nahi' },
  { text: 'aath hazaar rupaye' },
  { text: 'haan, ration card hai' },
  { text: 'aage badho' },
  { text: 'haan' },
];

/**
 * Scripted callers for the prototype controls: each mic tap plays the next step through the
 * SimulatedInput adapter, the same port a real microphone uses. DRAFT wording (D14).
 */
export const DEMO_PATHS: readonly DemoPath[] = [
  {
    id: 'happy',
    label: 'demo_happy',
    steps: { te: [TE_SAMPLE, ...answers('te', 'ఆరు వేలు'), { text: 'అవును' }], en: [EN_SAMPLE, ...answers('en', '6000'), { text: 'yes' }] },
  },
  {
    id: 'missing',
    label: 'demo_missing',
    steps: {
      te: [TE_SAMPLE, ...answers('te', 'నాకు తెలియదు'), { text: 'నాకు తెలియదు' }, { text: 'అవును' }],
      en: [EN_SAMPLE, ...answers('en', "I don't know"), { text: "I don't know" }, { text: 'yes' }],
    },
  },
  {
    id: 'failed',
    label: 'demo_failed',
    steps: { te: [TE_SAMPLE, ...answers('te', '12000'), { text: 'అవును' }], en: [EN_SAMPLE, ...answers('en', '12000'), { text: 'yes' }] },
  },
  {
    id: 'correction',
    label: 'demo_correction',
    steps: {
      te: [TE_SAMPLE, ...answers('te', 'ఆరు వేలు', 'ముగ్గురు, 12, 9, 4'), { text: 'అవును' }],
      en: [EN_SAMPLE, ...answers('en', '6000', 'three children, 12, 9 and 4'), { text: 'yes' }],
    },
  },
  {
    id: 'selfcorrect',
    label: 'demo_selfcorrect',
    steps: {
      te: [
        TE_SAMPLE,
        { text: 'ముప్పై ఐదు, కాదు కాదు, నలభై' },
        { text: 'వితంతువు' },
        { text: 'ఇద్దరు, 10, 7' },
        { text: 'భూమి లేదు' },
        { text: 'ఆరు వేలు' },
        { text: 'వయసు తప్పు, ముప్పై ఐదు' },
        { text: 'నా దగ్గర రేషన్ కార్డు ఉంది' },
        TE_GO_AHEAD,
        { text: 'అవును' },
      ],
      en: [
        EN_SAMPLE,
        { text: 'thirty five, actually forty' },
        { text: 'widowed' },
        { text: 'umm two children, 10 and 7' },
        { text: 'no land' },
        { text: '6000' },
        { text: 'actually, change my age to 35' },
        { text: 'I have a ration card' },
        EN_GO_AHEAD,
        { text: 'yes' },
      ],
    },
  },
  {
    id: 'readback',
    label: 'demo_readback',
    steps: {
      te: [TE_SAMPLE, ...answersBeforeReadback('te', 'ఆరు వేలు'), { text: 'వయసు నలభై' }, TE_GO_AHEAD, { text: 'అవును' }],
      en: [EN_SAMPLE, ...answersBeforeReadback('en', '6000'), { text: 'age 40' }, EN_GO_AHEAD, { text: 'yes' }],
    },
  },
  {
    id: 'lowconf',
    label: 'demo_lowconf',
    steps: {
      te: [TE_SAMPLE, { text: 'ముప్పై', confidence: 0.3 }, { text: 'ముప్పై', confidence: 0.3 }, ...answers('te', 'ఆరు వేలు'), { text: 'అవును' }],
      en: [EN_SAMPLE, { text: 'thirty', confidence: 0.3 }, { text: 'thirty', confidence: 0.3 }, ...answers('en', '6000'), { text: 'yes' }],
    },
  },
  { id: 'hindi', label: 'demo_hindi', steps: { te: HINDI, en: HINDI } },
  { id: 'hinglish', label: 'demo_hinglish', steps: { te: HINGLISH, en: HINGLISH } },
  {
    id: 'offtopic',
    label: 'demo_offtopic',
    steps: {
      te: [{ text: 'ఈ రోజు వాతావరణం ఎలా ఉంది' }, TE_SAMPLE, ...answers('te', 'ఆరు వేలు'), { text: 'అవును' }],
      en: [{ text: 'what is the weather today' }, EN_SAMPLE, ...answers('en', '6000'), { text: 'yes' }],
    },
  },
];
