/**
 * @name architecture.test.ts
 * @functionality Enforces the layer rules: forbidden imports, browser APIs, any, script text outside i18n.
 * @layer tests
 * @see docs/architecture.md
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import layersJson from './layers.json';

const LayerSpecSchema = z.object({
  mayImport: z.array(z.string()),
  packages: z.array(z.string()),
  noDom: z.boolean(),
  deterministic: z.boolean(),
});
const OutsideSpecSchema = z.object({
  mayImport: z.array(z.string()),
  packages: z.array(z.string()),
  mayImportFiles: z.array(z.string()),
  data: z.boolean(),
});
const LayersSchema = z.object({
  $comment: z.string(),
  layers: z.record(z.string(), LayerSpecSchema),
  dataImporters: z.array(z.string()),
  outsideSrc: z.record(z.string(), OutsideSpecSchema),
  domGlobals: z.array(z.string()),
  nondeterministicGlobals: z.array(z.string()),
});

const LAYERS = LayersSchema.parse(layersJson);
const LAYER_NAMES = Object.keys(LAYERS.layers);

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const DATA_DIRS = [join(ROOT, 'data'), join(ROOT, 'tests', 'fixtures')];
const I18N = join(SRC, 'i18n');

interface Violation {
  file: string;
  reason: string;
}

type Target = { kind: 'layer'; layer: string } | { kind: 'data' } | { kind: 'package'; name: string } | { kind: 'outside' };

function toPosix(p: string): string {
  return p.split(sep).join('/');
}

function layerOf(absPath: string): string | null {
  const rel = toPosix(relative(SRC, absPath));
  if (rel.startsWith('..')) return null;
  const first = rel.split('/')[0];
  return first !== undefined && LAYER_NAMES.includes(first) ? first : null;
}

function packageName(specifier: string): string {
  const parts = specifier.split('/');
  const scoped = specifier.startsWith('@');
  return (scoped ? parts.slice(0, 2) : parts.slice(0, 1)).join('/');
}

function classifyImport(fromFile: string, specifier: string): Target {
  if (!specifier.startsWith('.') && !specifier.startsWith('/')) {
    return { kind: 'package', name: packageName(specifier) };
  }
  const target = resolve(dirname(fromFile), specifier);
  if (DATA_DIRS.some((dir) => !toPosix(relative(dir, target)).startsWith('..'))) return { kind: 'data' };
  const layer = layerOf(target);
  return layer === null ? { kind: 'outside' } : { kind: 'layer', layer };
}

// Removes comments and string/template contents so token checks only see code.
function stripCommentsAndStrings(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/`(?:\\[\s\S]|[^\\`])*`/g, '``')
    .replace(/'(?:\\.|[^\\'\n])*'/g, "''")
    .replace(/"(?:\\.|[^\\"\n])*"/g, '""');
}

function importSpecifiers(source: string): string[] {
  const specifiers: string[] = [];
  const patterns = [
    /\b(?:import|export)\s[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/g,
    /\bimport\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      if (match[1] !== undefined) specifiers.push(match[1]);
    }
  }
  return specifiers;
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function usesGlobal(code: string, name: string): boolean {
  return new RegExp(`(?<![\\w$.])${escapeRegex(name)}(?![\\w$])`).test(code);
}

function checkFile(absPath: string, source: string): Violation[] {
  const file = toPosix(relative(ROOT, absPath));
  const layer = layerOf(absPath);
  if (layer === null) return [{ file, reason: 'file is not inside a known src/<layer>/ folder' }];
  const spec = LAYERS.layers[layer];
  if (spec === undefined) return [{ file, reason: `unknown layer '${layer}'` }];

  const violations: Violation[] = [];
  for (const specifier of importSpecifiers(source)) {
    const target = classifyImport(absPath, specifier);
    if (target.kind === 'package' && !spec.packages.includes('*') && !spec.packages.includes(target.name)) {
      violations.push({ file, reason: `layer '${layer}' may not import package '${target.name}'` });
    }
    if (target.kind === 'layer' && target.layer !== layer && !spec.mayImport.includes(target.layer)) {
      violations.push({ file, reason: `layer '${layer}' may not import layer '${target.layer}'` });
    }
    if (target.kind === 'data' && !LAYERS.dataImporters.includes(layer)) {
      violations.push({ file, reason: `layer '${layer}' may not import data files` });
    }
    if (target.kind === 'outside') {
      violations.push({ file, reason: `import '${specifier}' leaves src/, data/ and tests/fixtures/` });
    }
  }

  const code = stripCommentsAndStrings(source);
  if (spec.noDom) {
    for (const g of LAYERS.domGlobals) {
      if (usesGlobal(code, g)) violations.push({ file, reason: `layer '${layer}' uses browser API '${g}'` });
    }
  }
  if (spec.deterministic) {
    for (const g of LAYERS.nondeterministicGlobals) {
      if (usesGlobal(code, g)) violations.push({ file, reason: `layer '${layer}' uses non-deterministic '${g}'` });
    }
  }
  if (/\bany\b/.test(code)) violations.push({ file, reason: "uses 'any'" });

  const insideI18n = !toPosix(relative(I18N, absPath)).startsWith('..');
  if (!insideI18n && /[\p{Script=Devanagari}\p{Script=Telugu}]/u.test(source)) {
    violations.push({ file, reason: 'Telugu/Devanagari text outside src/i18n/' });
  }
  return violations;
}

function sourceFiles(dir: string): string[] {
  // src/ does not exist in the scaffold commit; nothing to check is not a failure.
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

function check(relPath: string, source: string): string[] {
  return checkFile(join(ROOT, relPath), source).map((v) => v.reason);
}

describe('architecture checker (synthetic sources)', () => {
  it('allows a domain file to import zod and its own files', () => {
    expect(check('src/domain/rules.ts', "import { z } from 'zod';\nimport type { Facts } from './types';")).toEqual([]);
  });

  it('rejects domain importing another layer, React or data', () => {
    const reasons = check(
      'src/domain/rules.ts',
      "import { App } from '../app/App';\nimport React from 'react';\nimport s from '../../data/schemes/telangana.json';",
    );
    expect(reasons).toEqual([
      "layer 'domain' may not import layer 'app'",
      "layer 'domain' may not import package 'react'",
      "layer 'domain' may not import data files",
    ]);
  });

  it('rejects browser APIs and non-determinism in pure layers but ignores them in strings and comments', () => {
    expect(check('src/domain/facts.ts', 'const x = window.location; const t = Date.now(); const r = Math.random();')).toEqual([
      "layer 'domain' uses browser API 'window'",
      "layer 'domain' uses non-deterministic 'Date'",
      "layer 'domain' uses non-deterministic 'Math.random'",
    ]);
    expect(check('src/conversation/machine.ts', "// window and fetch are not used\nconst s = 'document Date';")).toEqual([]);
  });

  it('applies the matrix for every layer pair', () => {
    for (const from of LAYER_NAMES) {
      const spec = LAYERS.layers[from];
      for (const to of LAYER_NAMES) {
        if (from === to || spec === undefined) continue;
        const reasons = check(`src/${from}/x.ts`, `import { y } from '../${to}/y';`);
        expect(reasons.length === 0, `${from} -> ${to}`).toBe(spec.mayImport.includes(to));
      }
    }
  });

  it('rejects files outside known layers, imports that leave src, and any', () => {
    expect(check('src/stray.ts', '')).toEqual(['file is not inside a known src/<layer>/ folder']);
    expect(check('src/adapters/a.ts', "import { x } from '../../server/index';")).toEqual([
      "import '../../server/index' leaves src/, data/ and tests/fixtures/",
    ]);
    expect(check('src/ports/p.ts', 'export type T = any;')).toEqual(["uses 'any'"]);
  });

  it('rejects Telugu or Devanagari outside src/i18n', () => {
    expect(check('src/app/App.tsx', "const s = 'వద్దు';")).toEqual(['Telugu/Devanagari text outside src/i18n/']);
    expect(check('src/i18n/te.ts', "export const s = 'వద్దు';")).toEqual([]);
  });
});

/** Code outside src/ (the turn service) may reach into src/ only through the layers it is allowed (D46, D61). */
function checkOutsideFile(dirKey: string, absPath: string, source: string): Violation[] {
  const spec = LAYERS.outsideSrc[dirKey];
  const file = toPosix(relative(ROOT, absPath));
  if (spec === undefined) return [{ file, reason: `unknown outside-src folder '${dirKey}'` }];
  const ownDir = join(ROOT, dirKey);
  const violations: Violation[] = [];
  for (const specifier of importSpecifiers(source)) {
    const target = classifyImport(absPath, specifier);
    if (target.kind === 'package') {
      const allowed = spec.packages.includes(target.name) || (target.name.startsWith('node:') && spec.packages.includes('node:*'));
      if (!allowed) violations.push({ file, reason: `'${dirKey}' may not import package '${target.name}'` });
    }
    if (target.kind === 'layer' && !spec.mayImport.includes(target.layer)) violations.push({ file, reason: `'${dirKey}' may not import layer '${target.layer}'` });
    if (target.kind === 'data' && !spec.data) violations.push({ file, reason: `'${dirKey}' may not import data files` });
    if (target.kind === 'outside') {
      const resolved = toPosix(relative(ROOT, resolve(dirname(absPath), specifier)));
      const inOwnDir = !toPosix(relative(ownDir, resolve(dirname(absPath), specifier))).startsWith('..');
      if (!inOwnDir && !spec.mayImportFiles.some((f) => resolved === f.replace(/\.ts$/, '') || resolved === f)) {
        violations.push({ file, reason: `'${dirKey}' may not import '${specifier}'` });
      }
    }
  }
  if (/\bany\b/.test(stripCommentsAndStrings(source))) violations.push({ file, reason: "uses 'any'" });
  if (/[\p{Script=Devanagari}\p{Script=Telugu}]/u.test(source)) violations.push({ file, reason: 'Telugu/Devanagari text outside src/i18n/' });
  return violations;
}

describe('architecture outside src/ (turn service)', () => {
  it('rejects the app, adapters, test page, React and LiveKit; allows domain, conversation, data and node', () => {
    const at = join(ROOT, 'server/turn/x.ts');
    const reasons = (source: string): string[] => checkOutsideFile('server/turn', at, source).map((v) => v.reason);
    const lines = (...l: string[]): string => l.join('\n');
    expect(reasons(lines("import { a } from '../../src/app/App';", "import { b } from '../../src/adapters/x';", "import React from 'react';"))).toEqual([
      "'server/turn' may not import layer 'app'",
      "'server/turn' may not import layer 'adapters'",
      "'server/turn' may not import package 'react'",
    ]);
    expect(reasons(lines("import { c } from '../../src/testpage/TestPage';", "import { d } from 'livekit-client';"))).toEqual([
      "'server/turn' may not import layer 'testpage'",
      "'server/turn' may not import package 'livekit-client'",
    ]);
    expect(
      reasons(
        lines(
          "import { z } from 'zod';",
          "import { createServer } from 'node:http';",
          "import { reduce } from '../../src/conversation/machine';",
          "import s from '../../data/schemes/telangana.json';",
          "import { loadEnvFile } from '../envFile';",
          "import { x } from './sessions';",
        ),
      ),
    ).toEqual([]);
    expect(reasons("import { y } from '../geminiExtract';")).toEqual(["'server/turn' may not import '../geminiExtract'"]);
  });

  it('every turn-service file respects the rule', () => {
    const violations = Object.keys(LAYERS.outsideSrc).flatMap((dirKey) =>
      sourceFiles(join(ROOT, dirKey)).flatMap((f) => checkOutsideFile(dirKey, f, readFileSync(f, 'utf8'))),
    );
    expect(violations).toEqual([]);
  });
});

describe('architecture of src/', () => {
  it('every file respects the dependency rule', () => {
    const violations = sourceFiles(SRC).flatMap((f) => checkFile(f, readFileSync(f, 'utf8')));
    expect(violations).toEqual([]);
  });
});
