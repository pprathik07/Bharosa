/**
 * @name scan.ts
 * @functionality `npm run scan`: fails if a tracked file holds something that looks like a key, a voice ID or a client name.
 * @layer scripts (repo hygiene)
 * @see docs/decisions.md D44, docs/edge.md N12
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { findSecrets, parseDenylist } from './scanRules';

const DENYLIST_FILE = '.scan-denylist';

function trackedFiles(): string[] {
  const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' });
  return out.split('\0').filter((path) => path !== '');
}

function main(): void {
  const denylist = existsSync(DENYLIST_FILE) ? parseDenylist(readFileSync(DENYLIST_FILE, 'utf8')) : [];
  const findings = trackedFiles().flatMap((path) => {
    if (!existsSync(path)) return [];
    return findSecrets(path, readFileSync(path, 'utf8'), denylist);
  });
  for (const finding of findings) console.error(`${finding.path}:${String(finding.line)}  ${finding.reason}`);
  // Only the count of denylist words is printed, never the words themselves.
  console.info(`scan: ${String(findings.length)} finding(s); denylist entries checked: ${String(denylist.length)}`);
  if (findings.length > 0) process.exitCode = 1;
}

main();
