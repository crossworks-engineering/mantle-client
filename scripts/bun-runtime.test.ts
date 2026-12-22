import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The tests always run on Bun, and it must be the pinned one.
 *
 * scripts/bun.sh sets MANTLE_EXPECT_RUNTIME=bun for a `:bun` run (verify:bun),
 * and then the `node` its tools find on PATH must be that Bun too.
 * next.config.ts and the host build check the variable inside the tool, so a
 * dev:bun, build:bun or e2e:workspace:bun on Node fails. In a plain
 * `bun run verify`, where `node` is Node, this file proves those checks fail on
 * it, and that next.config.ts does nothing when the variable is unset.
 */
const ROOT = join(__dirname, '..');
const pinned = readFileSync(join(ROOT, '.bun-version'), 'utf8').trim();
const nodeOnPath = execFileSync('node', ['-p', 'process.versions.bun ?? "node"'], {
  encoding: 'utf8',
}).trim();

describe('the runtime of a test run', () => {
  it('is the pinned Bun', () => {
    expect(process.versions.bun).toBe(pinned);
  });

  // Only the exact value `bun` asks for anything, here as in next.config.ts
  // and the host build: a stray value in a shell must not turn the gate red.
  it('has that Bun as its `node` too when a :bun run asked for it', () => {
    if (process.env.MANTLE_EXPECT_RUNTIME !== 'bun') return;
    expect(nodeOnPath).toBe(pinned);
  });
});

// In a :bun run there is no Node on PATH to prove them on.
describe.skipIf(nodeOnPath !== 'node')('the runtime check, on Node', () => {
  const onNode = (args: string[], expected?: string) => {
    const env = { ...process.env, MANTLE_EXPECT_RUNTIME: expected };
    if (expected === undefined) delete env.MANTLE_EXPECT_RUNTIME;
    return spawnSync('node', args, { cwd: ROOT, env, encoding: 'utf8' });
  };
  const nextConfig = ['--require', 'tsx/cjs', '-e', "require('./client/web/next.config.ts')"];

  it('fails next.config.ts when Bun was asked for, and passes unset', () => {
    const asked = onNode(nextConfig, 'bun');
    expect(asked.status).not.toBe(0);
    expect(asked.stderr).toContain('but next runs on Node');
    const unset = onNode(nextConfig);
    expect(unset.stderr).toBe('');
    expect(unset.status).toBe(0);
  });

  it('fails the host build, before it builds, when Bun was asked for', () => {
    const r = onNode([join(ROOT, 'client/host/scripts/build.mjs')], 'bun');
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('but the host build runs on Node');
  });
});
