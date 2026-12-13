/**
 * @name CrashScreen.tsx
 * @functionality React error boundary: a render bug shows a message and a way back, never a blank page.
 * @layer app (UI)
 * @see docs/architecture.md §Failure domains
 */
import { Component } from 'react';
import type { ErrorInfo, JSX, ReactNode } from 'react';
import { DEFAULT_LANG } from '../config';
import { Bi } from './Bi';
import { buttonPrimary } from './ui';

interface CrashBoundaryProps {
  children: ReactNode;
}

interface CrashBoundaryState {
  crashed: boolean;
}

/** Nothing about the user is shown or kept; the console gets the stack for the developer. */
export class CrashBoundary extends Component<CrashBoundaryProps, CrashBoundaryState> {
  override state: CrashBoundaryState = { crashed: false };

  static getDerivedStateFromError(): CrashBoundaryState {
    return { crashed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info.componentStack);
  }

  override render(): ReactNode {
    return this.state.crashed ? <CrashScreen /> : this.props.children;
  }
}

function CrashScreen(): JSX.Element {
  return (
    <main className="mx-auto grid max-w-3xl justify-items-start gap-4 p-6" role="alert">
      <h1 className="text-xl font-extrabold text-not">
        <Bi k="ui_internal_error" lang={DEFAULT_LANG} />
      </h1>
      <a className={buttonPrimary} href="/">
        <Bi k="ui_start_again" lang={DEFAULT_LANG} />
      </a>
    </main>
  );
}
