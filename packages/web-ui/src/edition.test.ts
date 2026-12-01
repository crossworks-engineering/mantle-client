import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Bot } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EDITION } from './edition';

/**
 * The edition slot (docs/editions.md). Base ships MantleOS's own values; a
 * public sample edition here proves the menu hook reads the slot. The name
 * hook is proven in client/web/lib/brand-edition.test.ts.
 */

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

const BASE = {
  productName: 'MantleOS',
  marks: {
    icon: '/brand/mantleos-icon.svg',
    wordmark: '/brand/mantleos-logo.svg',
    stacked: '/brand/mantleos-logo-stacked.svg',
  },
  navGroups: [],
};

describe('the edition slot', () => {
  afterEach(() => {
    vi.doUnmock('./edition');
    vi.resetModules();
  });

  it('is MantleOS in base', () => {
    expect(EDITION).toEqual(BASE);
  });

  it('names stubs that exist', () => {
    const stubs = readFileSync(join(ROOT, 'scripts/edition-stubs.txt'), 'utf8')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    expect(stubs).toContain('packages/web-ui/src/edition.ts');
    for (const path of stubs) expect(existsSync(join(ROOT, path)), path).toBe(true);
  });

  it("appends a sample edition's menu group", async () => {
    vi.resetModules();
    vi.doMock('./edition', () => ({
      EDITION: {
        ...BASE,
        navGroups: [
          {
            after: 'Settings',
            group: {
              label: 'Sample edition',
              items: [{ name: 'Sample', href: '/sample-edition', icon: Bot }],
            },
          },
        ],
      },
    }));
    const { NAV_GROUPS } = await import('./layout/nav-items');
    const labels = NAV_GROUPS.map((g) => g.label);
    expect(labels).toContain('Sample edition');
    // After the client's own groups: an edition adds, it never reorders base.
    expect(labels.indexOf('Sample edition')).toBeGreaterThan(labels.indexOf('Settings'));
  });
});
