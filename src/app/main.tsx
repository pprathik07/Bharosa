/**
 * @name main.tsx
 * @functionality Entry point: mounts /tests, /call, /browser or the home route inside the crash boundary, loads styles.
 * @layer app (UI)
 * @see docs/system-design.md
 */
import { StrictMode } from 'react';
import type { JSX } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { CrashBoundary } from './components/CrashScreen';
import { CallPage } from './call/CallPage';
import { isBrowserRoute, isCallRoute, isTestRoute } from './config';
import { HomeRoute } from './HomeRoute';
import { TestPage } from '../testpage/TestPage';
// Tailwind and the design tokens, in one sheet (D110).
import './styles/app.css';

const rootElement = document.getElementById('root');
if (rootElement === null) {
  // index.html is part of the build; a missing mount point is a packaging bug, not a runtime state.
  throw new Error('Mount element #root not found in index.html');
}

/** One extra page each needs no router library; `/` picks Call mode or the browser flow itself (D112). */
function pageFor(pathname: string): JSX.Element {
  if (isTestRoute(pathname)) return <TestPage />;
  if (isCallRoute(pathname)) return <CallPage />;
  if (isBrowserRoute(pathname)) return <App />;
  return <HomeRoute />;
}

createRoot(rootElement).render(
  <StrictMode>
    <CrashBoundary>{pageFor(window.location.pathname)}</CrashBoundary>
  </StrictMode>,
);
