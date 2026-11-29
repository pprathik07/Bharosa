/**
 * @name vite.config.ts
 * @functionality Vite build and Vitest settings; adds the optional key-gated extractor routes to the dev server.
 * @layer build config
 * @see docs/system-design.md §9, §11
 */
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { bharosaApi } from './server/apiPlugin';

export default defineConfig(({ mode }) => ({
  // Keys come from .env or server/.env without a VITE_ prefix, so Vite never puts them in the browser bundle.
  plugins: [react(), bharosaApi({ ...loadEnv(mode, process.cwd(), ''), ...loadEnv(mode, 'server', '') })],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
}));
