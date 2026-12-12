/**
 * @name joinCall.test.ts
 * @functionality A refused microphone keeps the call (typed answers still work); only a failed room connection fails the call.
 * @layer test
 * @see docs/decisions.md D68, src/app/call/joinCall.ts
 */
import { describe, expect, it } from 'vitest';
import { joinCall } from '../../src/app/call/joinCall';

const ok = (): Promise<void> => Promise.resolve();
const refuse = (): Promise<void> => Promise.reject(new Error('NotAllowedError'));

describe('joinCall', () => {
  it('reports the microphone on when the room connects and the mic is allowed', async () => {
    await expect(joinCall({ connect: ok, enableMic: ok })).resolves.toEqual({ micOn: true });
  });

  it('keeps the call with the microphone off when the browser refuses it', async () => {
    await expect(joinCall({ connect: ok, enableMic: refuse })).resolves.toEqual({ micOn: false });
  });

  it('fails when the room itself cannot connect, without asking for the mic', async () => {
    let asked = false;
    const enableMic = (): Promise<void> => {
      asked = true;
      return Promise.resolve();
    };
    await expect(joinCall({ connect: refuse, enableMic })).rejects.toThrow();
    expect(asked).toBe(false);
  });
});
