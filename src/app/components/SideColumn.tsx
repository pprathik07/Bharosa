/**
 * @name SideColumn.tsx
 * @functionality The right-hand column: Your facts then Your schemes, swapped once there are results so the verdicts come first.
 * @layer app (UI)
 * @see docs/decisions.md D66 (6)
 */
import type { JSX, ReactNode } from 'react';

interface SideColumnProps {
  resultsFirst: boolean;
  facts: ReactNode;
  schemes: ReactNode;
  children?: ReactNode;
}

export function SideColumn({ resultsFirst, facts, schemes, children }: SideColumnProps): JSX.Element {
  return (
    <div className="col col-side">
      {resultsFirst ? schemes : facts}
      {resultsFirst ? facts : schemes}
      {children}
    </div>
  );
}
