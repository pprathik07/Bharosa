/**
 * @name segmented.ts
 * @functionality Class string for the header's segmented switches (Browser | Call, language): one bordered group, the chosen segment filled, a greyed-out segment when the call is not possible.
 * @layer app (UI)
 * @see docs/decisions.md D66 (1), D110
 */

export const segmented = [
  'inline-flex overflow-hidden rounded-sm border-[1.5px] border-primary-fill',
  '[&>*]:inline-flex [&>*]:min-h-11 [&>*]:items-center [&>*]:border-l [&>*]:border-line-strong [&>*]:bg-surface [&>*]:px-4 [&>*]:py-1 [&>*]:text-md [&>*]:text-ink [&>*]:no-underline',
  '[&>*:first-child]:border-l-0',
  "[&>[aria-pressed='true']]:bg-primary-fill [&>[aria-pressed='true']]:font-bold [&>[aria-pressed='true']]:text-on-primary",
  "[&>[aria-current='page']]:bg-primary-fill [&>[aria-current='page']]:font-bold [&>[aria-current='page']]:text-on-primary",
  "[&>[aria-disabled='true']]:cursor-not-allowed [&>[aria-disabled='true']]:text-missing",
  'max-md:[&>*]:px-2 max-md:[&>*]:text-sm',
].join(' ');
