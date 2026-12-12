/**
 * @name main.tsx
 * @functionality Entry point: mounts the app, the /tests page or the /call page inside the crash boundary, loads styles.
 * @layer app (UI)
 * @see docs/system-design.md
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { CrashBoundary } from './components/CrashScreen';
import { CallPage } from './call/CallPage';
import { isCallRoute, isTestRoute } from './config';
import { TestPage } from '../testpage/TestPage';
import './styles/tokens.css';
import './styles/layout.css';
import './styles/call.css';
import './styles/dock.css';
import './styles/results.css';
import './styles/pages.css';

const rootElement = document.getElementById('root');
if (rootElement === null) {
  // index.html is part of the build; a missing mount point is a packaging bug, not a runtime state.
  throw new Error('Mount element #root not found in index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <CrashBoundary>{isTestRoute(window.location.pathname) ? <TestPage /> : isCallRoute(window.location.pathname) ? <CallPage /> : <App />}</CrashBoundary>
  </StrictMode>,
);
