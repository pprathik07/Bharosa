/**
 * @name read.ts
 * @functionality `npm run spike:read`: reads [{id, text, lang}] as JSON on stdin and prints {id: heard facts} using the app's own rule-based extractor, so the spike shows what Bharosa would hear without copying any rule into Python.
 * @layer scripts
 * @see spike/sarvam_stt.py, docs/spike-report.md §1, docs/decisions.md D62
 */
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { LangSchema } from '../../src/conversation/callContract';
import { callContext } from '../../server/turn/context';

const InputSchema = z.array(z.object({ id: z.string(), text: z.string().max(1000), lang: LangSchema }).strict());

const items = InputSchema.parse(JSON.parse(readFileSync(0, 'utf8')));
const { extractor } = callContext();
const read = Object.fromEntries(items.map((item) => [item.id, extractor.extract(item.text, item.lang).facts]));
console.info(JSON.stringify(read));
