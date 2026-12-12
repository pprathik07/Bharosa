/**
 * @name lines.ts
 * @functionality `npm run spike:lines -- --lang te`: prints, as JSON, the five phrase-bank lines the Cartesia spike speaks (one with a number), so Python never holds spoken text.
 * @layer scripts
 * @see spike/cartesia_tts.py, docs/spike-report.md §2, docs/decisions.md D62
 */
import { phrase } from '../../src/conversation/phrases';
import { FACT_NAME_KEYS } from '../../src/i18n/keys';
import { langArg } from '../clips/manifestFile';

const lang = langArg(process.argv);
// 62 is the spike's number on purpose: it is the "60s" half of the 20/60 pair Telugu speech can confuse.
const lines = [
  { key: 'greeting', text: phrase('greeting', lang).text },
  { key: 'ask_age', text: phrase('ask_age', lang).text },
  { key: 'readback_line', text: phrase('readback_line', lang, { factName: phrase(FACT_NAME_KEYS.age, lang).text, value: '62' }).text },
  { key: 'readback_prompt', text: phrase('readback_prompt', lang).text },
  { key: 'goodbye', text: phrase('goodbye', lang).text },
];
console.info(JSON.stringify(lines));
