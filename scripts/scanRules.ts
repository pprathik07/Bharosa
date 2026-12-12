/**
 * @name scanRules.ts
 * @functionality Pure rules for the repo scan: key shapes, voice-ID-like UUIDs and denylisted client names, per line.
 * @layer scripts (repo hygiene)
 * @see docs/decisions.md D44
 */

export interface Finding {
  path: string;
  line: number;
  reason: string;
}

interface Pattern {
  reason: string;
  regex: RegExp;
}

// Shapes of real keys, not exact formats: a false alarm is cheap, a leaked key is not.
const PATTERNS: readonly Pattern[] = [
  { reason: 'looks like a Google API key', regex: /AIza[0-9A-Za-z_-]{30,}/ },
  { reason: 'looks like an Anthropic key', regex: /sk-ant-[A-Za-z0-9_-]{16,}/ },
  { reason: 'looks like a Cartesia key', regex: /sk_car_[A-Za-z0-9_-]{12,}/ },
  { reason: 'looks like an OpenAI-style key', regex: /\bsk-[A-Za-z0-9]{32,}/ },
  { reason: 'looks like a LiveKit API key', regex: /\bAPI[A-Za-z0-9]{10,14}\b/ },
  { reason: 'looks like a UUID (voice IDs must live in .env)', regex: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i },
  { reason: 'a secret assigned in code', regex: /(api[_-]?key|secret|token)\s*[:=]\s*['"][A-Za-z0-9_\-+/]{20,}['"]/i },
];

// Lock files carry integrity hashes and binary assets are not text; neither can hold a typed key.
const SKIP = [/package-lock\.json$/, /\.(wav|mp3|png|jpe?g|webp|pdf|ico|woff2?)$/i];

export function parseDenylist(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => line.toLowerCase());
}

export function findSecrets(path: string, content: string, denylist: readonly string[]): Finding[] {
  if (SKIP.some((skip) => skip.test(path))) return [];
  const findings: Finding[] = [];
  content.split('\n').forEach((text, index) => {
    for (const pattern of PATTERNS) {
      if (pattern.regex.test(text)) findings.push({ path, line: index + 1, reason: pattern.reason });
    }
    const lower = text.toLowerCase();
    if (denylist.some((word) => lower.includes(word))) findings.push({ path, line: index + 1, reason: 'contains a denylisted name' });
  });
  return findings;
}
