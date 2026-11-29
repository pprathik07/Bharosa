/**
 * @name vite.config.ts
 * @functionality Vite build and Vitest settings.
 * @layer build config
 * @see docs/system-design.md §9
 */
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
