/**
 * @name list.ts
 * @functionality `npm run clips:list -- --lang te`: prints each fixed line's file name and exact text, for the person recording them.
 * @layer scripts
 * @see docs/clips.md
 */
import { CLIP_KEYS } from '../../src/conversation/clips';
import { phrase } from '../../src/conversation/phrases';
import { langArg } from './manifestFile';

const lang = langArg(process.argv);
CLIP_KEYS.forEach((key, index) => {
  console.info(`${String(index + 1).padStart(2, ' ')}. ${key}.wav\n    ${phrase(key, lang).text}\n`);
});
