/**
 * @name stageUi.ts
 * @functionality Class strings the browser stage and the /call stage share: the stage card, the controls docked to the bottom on phones, the question, the orb row and the live words.
 * @layer app (UI)
 * @see docs/decisions.md D109 (1), D110, D111
 */
import { card } from './ui';

export const stage = `${card} flex flex-col gap-3`;
/** On phones the orb, the live words and the typed box stay under the thumb (D109 (1)). */
export const stageControls =
  'flex flex-col gap-3 border-t border-line bg-surface pt-3 max-md:sticky max-md:bottom-0 max-md:z-[2] max-md:-mx-4 max-md:-mb-4 max-md:rounded-b-lg max-md:px-4 max-md:pb-3 max-md:shadow-dock';
export const questionMain = 'text-2xl font-bold max-md:text-xl';
export const controlsRow = 'grid grid-cols-[1fr_auto_1fr] items-center gap-3';
export const liveWords = 'self-center max-w-full rounded-md border-[1.5px] border-dashed border-listening bg-accent-soft px-4 py-2 text-center text-body font-semibold';
export const caret = 'ml-1 inline-block h-[1em] w-0.5 animate-caret bg-ink align-[-2px]';
