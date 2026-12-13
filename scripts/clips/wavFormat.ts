/**
 * @name wavFormat.ts
 * @functionality Reads a WAV header and says why the call could not play it (stereo, not 16-bit PCM, not a WAV), or null when it can.
 * @layer scripts
 * @see docs/clips.md, docs/decisions.md D88, agent/bharosa_call/clips.py
 */

const PCM = 1;
const HEADER_MIN = 12;

/** Walks the RIFF chunks to "fmt "; the agent plays mono 16-bit PCM only, so anything else is named here. */
export function wavFormatProblem(bytes: Buffer): string | null {
  if (bytes.length < HEADER_MIN || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') return 'not a WAV file';
  let at = HEADER_MIN;
  while (at + 8 <= bytes.length) {
    const id = bytes.toString('ascii', at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    if (id === 'fmt ' && at + 24 <= bytes.length) {
      const format = bytes.readUInt16LE(at + 8);
      const channels = bytes.readUInt16LE(at + 10);
      const bits = bytes.readUInt16LE(at + 22);
      if (format !== PCM) return `not PCM (format ${String(format)})`;
      if (channels !== 1) return `stereo (${String(channels)} channels)`;
      if (bits !== 16) return `${String(bits)}-bit, not 16-bit PCM`;
      return null;
    }
    at += 8 + size + (size % 2);
  }
  return 'not a WAV file';
}
