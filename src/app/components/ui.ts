/**
 * @name ui.ts
 * @functionality Shared Tailwind class strings for the patterns every page repeats (card, buttons, notices, pills, the typed box) and a class joiner; tokens only, never a raw colour or size.
 * @layer app (UI)
 * @see docs/decisions.md D66 (1, 9), D110, D111
 */

/** Joins class names, skipping the ones a condition switched off. */
export function cx(...parts: readonly (string | false | null | undefined)[]): string {
  return parts.filter((p) => typeof p === 'string' && p !== '').join(' ');
}

/** Page frame shared by the browser flow and /call: stage ~45%, rail ~55%, one column under 900 px (D66 (6), D111). */
export const appFrame = 'mx-auto flex max-w-[1320px] flex-col gap-4 px-6 pt-4 pb-8 max-md:px-4 max-md:pt-3';
export const layout = 'grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] items-start gap-4 max-[900px]:grid-cols-1';
export const column = 'flex min-w-0 flex-col gap-4';
/** Right rail sits on warm sand so the stage reads as the focus (Stitch). */
export const rail = 'flex min-w-0 flex-col gap-4 rounded-lg bg-surface-2 p-4 max-md:bg-transparent max-md:p-0';

export const card = 'rounded-lg border border-line bg-surface px-6 py-4 shadow-stage max-md:px-4 max-md:shadow-none';
export const cardHead = 'flex flex-wrap items-center justify-between gap-2';
export const zoneTitle = 'text-lg font-extrabold';
export const hint = 'text-md text-muted';

/** A bilingual label (D66 (8)): the gloss sits beside the main text. */
export const bi = 'inline-flex flex-wrap items-baseline gap-x-[0.45em]';

const buttonBase = 'inline-flex items-center justify-center gap-2 font-bold no-underline disabled:opacity-45';
export const buttonAccent = `${buttonBase} rounded-full bg-accent font-extrabold text-on-accent hover:brightness-105 [&_.gloss]:text-on-accent [&_.gloss]:opacity-80`;
export const buttonXl = 'min-h-16 self-start px-8 py-3 text-lg max-md:self-stretch';
export const buttonOutline = `${buttonBase} min-h-12 rounded-md border-2 border-primary-fill bg-surface px-4 py-2 text-primary`;
export const buttonPrimary = `${buttonBase} min-h-14 rounded-md bg-primary-fill px-4 py-2 text-on-primary hover:bg-primary-hover [&_.gloss]:text-on-primary`;
export const buttonLink = 'min-h-11 inline-flex items-center font-bold text-primary underline';
export const controlSide = `${buttonBase} min-h-12 whitespace-nowrap rounded-md border border-line-strong bg-surface px-3 py-2 text-muted`;

export const pill = 'inline-flex items-center whitespace-nowrap rounded-full px-2 py-1 text-sm font-semibold';
export const pillQuiet = `${pill} bg-surface-2 text-muted`;
export const pillSample = `${pill} border border-accent bg-banner-bg uppercase tracking-wide text-banner-text`;

const noticeBase = 'flex items-start gap-3 rounded-md px-4 py-3 text-body [&_svg]:mt-1 [&_svg]:flex-none';
export const noticeInfo = `${noticeBase} bg-info-bg text-info [&_.gloss]:text-info`;
export const noticeWarn = `${noticeBase} bg-may-bg text-may [&_.gloss]:text-may`;
export const noticeError = `${noticeBase} bg-not-bg text-not [&_.gloss]:text-not`;

export const chip = 'min-h-12 rounded-sm border-[1.5px] border-primary-fill bg-primary-soft px-4 py-2 text-left font-bold text-primary hover:brightness-95';
export const typedInput =
  'min-h-12 min-w-0 flex-1 rounded-md border-[1.5px] border-line-strong bg-surface px-4 py-2 text-ink placeholder:text-muted';

/** Trust / honesty chips on the first screen (D111). */
export const trustChip = 'inline-flex items-center gap-2 rounded-sm bg-surface-2 px-3 py-2 text-sm font-semibold text-muted';

/** A <details> summary with a chevron that turns when it opens; at least 44 px tall. */
export const disclosureSummary =
  'flex min-h-12 cursor-pointer list-none items-center gap-2 text-md font-bold text-muted [&>svg]:-rotate-90 [&>svg]:transition-transform group-open:[&>svg]:rotate-0';
