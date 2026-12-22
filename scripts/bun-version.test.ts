import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * .bun-version is the one place the Bun version is stated (docs/bun-tooling.md).
 * The box image runs Bun too, and scripts/install-bun.sh (what CI installs
 * from) holds the checksum for one version, so all three must agree: a
 * Node and Bun compare made on one Bun says nothing about another.
 */
const ROOT = join(__dirname, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const pinned = read('.bun-version').trim();

describe('the Bun version', () => {
  it('is one exact version', () => {
    expect(pinned).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('is the version the box image runs', () => {
    const images = [
      ...read('Dockerfile').matchAll(
        /^FROM\s+oven\/bun:([^\s@]+?)(?:-slim)?(?:@sha256:[0-9a-f]{64})?(?:\s|$)/gm,
      ),
    ];
    expect(images.length).toBeGreaterThan(0);
    for (const m of images) expect(m[1]).toBe(pinned);
  });

  // `packageManager` names Bun so that an old `pnpm <script>` stops with "This
  // project is configured to use bun". Without it pnpm installs its own tree
  // over Bun's first.
  it('is the version package.json names', () => {
    expect(JSON.parse(read('package.json')).packageManager).toBe(`bun@${pinned}`);
  });

  it('is the version install-bun.sh holds a checksum for', () => {
    const pin = read('scripts/install-bun.sh').match(/^PINNED="(\S+) ([0-9a-f]{64})"$/m);
    expect(pin?.[1]).toBe(pinned);
  });

  it('is installed in CI through install-bun.sh only', () => {
    for (const name of ['verify.yml', 'bun-lane.yml']) {
      const workflow = read(`.github/workflows/${name}`);
      expect(workflow, name).toContain('scripts/install-bun.sh');
      expect(workflow, name).not.toMatch(/setup-bun|bun\.sh\/install/);
    }
  });
});
