/**
 * `bun run test [part of a path ...] [bun test flags ...]`: the tests, on `bun test`.
 * Which files hold tests, and what runs before each one, is in bunfig.toml.
 *
 * `bun test` passes a test file that holds no test at all, as when the list a
 * file makes its tests from is empty. This script fails it, and does nothing
 * else.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const tmp = mkdtempSync(join(tmpdir(), 'mantle-client-test-'));
const report = join(tmp, 'junit.xml');
let status: number;
try {
  const run = spawnSync(
    process.execPath,
    [
      '--no-env-file',
      'test',
      '--isolate=modules',
      '--parallel',
      '--timeout=15000',
      '--only-failures',
      '--reporter=junit',
      `--reporter-outfile=${report}`,
      '--reporter-junit-suites=flat',
      ...args,
    ],
    { stdio: 'inherit' },
  );
  status = run.status ?? 1;
  // No report: `bun test` stopped before it ran a file, and said why.
  const junit = status === 0 ? readFileSync(report, 'utf8') : '';
  // `-t <name>` leaves files without a test on purpose.
  const byName = args.some((a) => /^(-t|--test-name-pattern)(=|$)/.test(a));
  const empty = [...junit.matchAll(/<testsuite [^>]*>/g)]
    .filter(([suite]) => / tests="0"/.test(suite))
    .map(([suite]) => suite.match(/ file="([^"]*)"/)?.[1]);
  if (empty.length > 0 && !byName) {
    console.error(`\n No test found in: ${empty.join(', ')}`);
    status = 1;
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
process.exit(status);
