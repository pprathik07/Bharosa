/**
 * @name env.d.ts
 * @functionality Types for the optional VITE_* settings.
 * @layer app (UI)
 * @see docs/system-design.md §5
 */
/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DEFAULT_LANG?: string;
  readonly VITE_EXTRACTOR?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
