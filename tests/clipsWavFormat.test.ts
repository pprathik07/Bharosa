/**
 * @name clipsWavFormat.test.ts
 * @functionality The clip importer refuses stereo, non-16-bit and unreadable WAV files with a plain reason (D88).
 * @layer test
 * @see scripts/clips/wavFormat.ts, docs/decisions.md D88
 */
import { describe, expect, it } from 'vitest';
import { wavFormatProblem } from '../scripts/clips/wavFormat';

function wav(channels: number, bits: number, format = 1): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(format, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(16000, 24);
  header.writeUInt32LE(16000 * channels * (bits / 8), 28);
  header.writeUInt16LE(channels * (bits / 8), 32);
  header.writeUInt16LE(bits, 34);
  header.write('data', 36, 'ascii');
  return header;
}

describe('clip WAV format (D88)', () => {
  it('mono 16-bit PCM is fine', () => {
    expect(wavFormatProblem(wav(1, 16))).toBeNull();
  });

  it('stereo, 24-bit, float and non-WAV files are refused with the reason', () => {
    expect(wavFormatProblem(wav(2, 16))).toBe('stereo (2 channels)');
    expect(wavFormatProblem(wav(1, 24))).toBe('24-bit, not 16-bit PCM');
    expect(wavFormatProblem(wav(1, 32, 3))).toBe('not PCM (format 3)');
    expect(wavFormatProblem(Buffer.from('ID3 not a wav at all, an mp3 renamed'))).toBe('not a WAV file');
    expect(wavFormatProblem(Buffer.alloc(4))).toBe('not a WAV file');
  });
});
