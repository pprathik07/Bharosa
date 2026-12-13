/**
 * @name callLines.ts
 * @functionality On the call, an acknowledgement and the question or read-back intro after it become one spoken line, so there is no pause between them; a recorded question clip keeps them apart.
 * @layer turnservice
 * @see docs/decisions.md D48, D95
 */
import type { CallLine } from '../../src/conversation/callContract';
import { ACK_KEYS } from '../../src/conversation/smoothLines';

const isAck = (line: CallLine): boolean => (ACK_KEYS as readonly string[]).includes(line.key);
/** The lines an acknowledgement is put before (D94): a fresh question or the read-back intro. */
const followsAck = (line: CallLine): boolean => line.key.startsWith('ask_') || line.key === 'readback_intro';

export function mergeAcknowledgements(lines: readonly CallLine[]): CallLine[] {
  const out: CallLine[] = [];
  for (const line of lines) {
    const previous = out.at(-1);
    if (previous !== undefined && isAck(previous) && followsAck(line) && line.clip === null && previous.lang === line.lang) {
      out[out.length - 1] = { ...line, text: `${previous.text} ${line.text}`, speak: previous.speak && line.speak };
    } else {
      out.push(line);
    }
  }
  return out;
}
