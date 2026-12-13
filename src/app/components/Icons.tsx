/**
 * @name Icons.tsx
 * @functionality Inline SVG icon set (no icon font, no network).
 * @layer app (UI)
 * @see docs/system-design.md §7
 */
import type { JSX, ReactNode } from 'react';

interface IconProps {
  size?: number;
}

function Svg({ size = 22, children }: IconProps & { children: ReactNode }): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function MicIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0M12 17v5" />
    </Svg>
  );
}

export function StopIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </Svg>
  );
}

export function SendIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M4 12l16-8-6 16-2-7z" />
    </Svg>
  );
}

export function CheckIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M5 12.5l4.5 4.5L19 7" />
    </Svg>
  );
}

export function CrossIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M6 6l12 12M18 6L6 18" />
    </Svg>
  );
}

export function QuestionIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M9.2 9a3 3 0 1 1 4.3 2.7c-.9.4-1.5 1.2-1.5 2.1v.4M12 18h.01" />
    </Svg>
  );
}

export function SpeakerIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M4 9v6h4l5 4V5L8 9z" />
      <path d="M16.5 8.5a5 5 0 0 1 0 7" />
    </Svg>
  );
}

export function RestartIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M4 4v6h6" />
      <path d="M5.5 15a7 7 0 1 0 1.2-7.4L4 10" />
    </Svg>
  );
}

export function PhoneIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
    </Svg>
  );
}

export function ShieldIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
      <path d="M9 12l2 2 4-4" />
    </Svg>
  );
}

export function KeyboardIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <rect x="2" y="6" width="20" height="12" rx="2" />
      <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" />
    </Svg>
  );
}

export function CodeIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M8 8l-4 4 4 4M16 8l4 4-4 4" />
    </Svg>
  );
}

export function LockIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </Svg>
  );
}

export function MicOffIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M3 3l18 18" />
      <path d="M9 9v1a3 3 0 0 0 5 2.2M15 9.3V5a3 3 0 0 0-5.7-1.3" />
      <path d="M5 10a7 7 0 0 0 11 5.7M19 10a7 7 0 0 1-.6 2.8M12 17v5" />
    </Svg>
  );
}

export function SunIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </Svg>
  );
}

export function MoonIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
    </Svg>
  );
}

export function ScaleIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M12 3v18M7 21h10M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z" />
    </Svg>
  );
}

export function DocIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <rect x="4" y="3" width="16" height="18" rx="3" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </Svg>
  );
}

export function RedoIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M20 4v6h-6" />
      <path d="M18.5 15a7 7 0 1 1-1.2-7.4L20 10" />
    </Svg>
  );
}

export function PencilIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
      <path d="M13.5 6.5l4 4" />
    </Svg>
  );
}

export function MinusIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M6 12h12" />
    </Svg>
  );
}

export function EarIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M7 9a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-6 0" />
      <path d="M10 10a2 2 0 0 1 4 0" />
    </Svg>
  );
}

export function MessageIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M4 5h16v11H8l-4 4z" />
    </Svg>
  );
}

/** Brand mark: an open hand holding a small circle, the "support" in Bharosa. */
export function MoreIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <circle cx="5" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="19" cy="12" r="1.5" />
    </Svg>
  );
}

export function ChevronIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="m6 9 6 6 6-6" />
    </Svg>
  );
}

export function BrandMark({ size = 40 }: IconProps): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <rect width="40" height="40" rx="12" fill="var(--brand)" />
      <circle cx="20" cy="14" r="5" fill="var(--on-brand)" />
      <path d="M8 22c3 0 5.5 3 12 3s9-3 12-3v4c-3 0-5.5 5-12 5S11 26 8 26z" fill="var(--on-brand)" />
    </svg>
  );
}
