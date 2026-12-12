/**
 * @name eslint.config.js
 * @functionality Lint rules: strict TypeScript, no any, and per-layer import/browser-API bans from tests/layers.json.
 * @layer build config
 * @see docs/architecture.md (dependency rule)
 */
import { readFileSync } from 'node:fs';
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

// The layer matrix lives in one JSON file so lint and tests/architecture.test.ts cannot drift.
// Lint gives fast editor feedback; the architecture test is the authoritative check.
const LAYERS = JSON.parse(readFileSync(new URL('./tests/layers.json', import.meta.url), 'utf8'));
const LAYER_NAMES = Object.keys(LAYERS.layers);

function layerOverrides() {
  return LAYER_NAMES.map((name) => {
    const spec = LAYERS.layers[name];
    const forbiddenLayers = LAYER_NAMES.filter((other) => other !== name && !spec.mayImport.includes(other));
    const patterns = [];
    if (forbiddenLayers.length > 0) {
      patterns.push({
        regex: `(^|/)(${forbiddenLayers.join('|')})(/|$)`,
        message: `Layer '${name}' may only import: ${spec.mayImport.join(', ') || 'its own files'} (see docs/architecture.md).`,
      });
    }
    if (!LAYERS.dataImporters.includes(name)) {
      patterns.push({ regex: '(^|/)(data|fixtures)/', message: `Layer '${name}' may not import data or fixture files directly.` });
    }
    if (!spec.packages.includes('*')) {
      patterns.push({ regex: '^react(-dom)?(/|$)', message: `Layer '${name}' may not import React.` });
    }
    const rules = { 'no-restricted-imports': ['error', { patterns }] };
    if (spec.noDom) {
      rules['no-restricted-globals'] = [
        'error',
        ...LAYERS.domGlobals.map((g) => ({ name: g, message: `No browser API in layer '${name}'.` })),
      ];
    }
    return { files: [`src/${name}/**/*.{ts,tsx}`], rules };
  });
}

export default tseslint.config(
  // Python virtual environments hold third-party JS that is not ours to lint.
  { ignores: ['dist', 'node_modules', 'coverage', 'docs', '**/.venv'] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  ...layerOverrides(),
  {
    files: ['eslint.config.js'],
    ...tseslint.configs.disableTypeChecked,
  },
);
