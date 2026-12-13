/**
 * @name HomeRoute.tsx
 * @functionality The `/` page: Call mode when the call is ready, the browser flow otherwise.
 * @layer app (UI)
 * @see docs/decisions.md D112, src/app/call/useCallStatus.ts
 */
import type { JSX } from 'react';
import { App } from './App';
import { CallPage } from './call/CallPage';
import { useCallStatus } from './call/useCallStatus';

/** Waits for the status rather than opening one page and swapping to the other a moment later. */
export function HomeRoute(): JSX.Element | null {
  const status = useCallStatus();
  if (status === null) return null;
  return status.ready ? <CallPage /> : <App />;
}
