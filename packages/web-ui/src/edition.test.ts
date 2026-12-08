import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Bot } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EDITION } from './edition';
import { EDITION_PATHS } from './edition-added';

/**
 * The edition slot (docs/editions.md). Base ships MantleOS's own values; an
 * edition build replaces them, so the slot is held to its shape. A public
 * sample edition here proves the two menu hooks (groups and items) read the
 * slot. The name hook is proven in client/web/lib/brand-edition.test.ts, the
 * open paths in client/web/lib/workspaces.test.ts.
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
  navItems: [],
  openPaths: [],
};

describe('the edition slot', () => {
  afterEach(() => {
    vi.doUnmock('./edition');
    vi.resetModules();
  });

  it('holds its shape (MantleOS in base)', () => {
    expect(typeof EDITION.productName).toBe('string');
    for (const mark of Object.values(EDITION.marks)) expect(mark).toMatch(/^\//);
    expect(Object.keys(EDITION.marks).sort()).toEqual(Object.keys(BASE.marks).sort());
    expect(Array.isArray(EDITION.navGroups)).toBe(true);
    expect(Array.isArray(EDITION.navItems)).toBe(true);
    for (const p of EDITION_PATHS) expect(p).toMatch(/^\/[a-z0-9-]/);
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

  it("places a sample edition's menu item after the named href, and never replaces an item", async () => {
    vi.resetModules();
    const sample = { name: 'Sample board', href: '/sample-edition-board', icon: Bot };
    vi.doMock('./edition', () => ({
      EDITION: {
        ...BASE,
        navItems: [
          // After Chats, an item the client itself adds to Workspace.
          { group: 'Workspace', after: '/chats', item: sample },
          // An href the menu has (here, one the client adds): skipped.
          { group: 'Settings', after: '', item: { ...sample, name: 'Not Chats', href: '/chats' } },
          // The edition's own href a second time: skipped.
          { group: 'Settings', after: '', item: { ...sample, name: 'Twice' } },
          // An href of a group the client adds (Admin): skipped.
          {
            group: 'Settings',
            after: '',
            item: { ...sample, name: 'Not Company sign-in', href: '/admin/company-sign-in' },
          },
        ],
      },
    }));
    const { NAV_GROUPS, ALL_NAV_ITEMS } = await import('./layout/nav-items');
    const workspace = NAV_GROUPS.find((g) => g.label === 'Workspace')!.items.map((i) => i.href);
    expect(workspace[workspace.indexOf('/chats') + 1]).toBe('/sample-edition-board');
    expect(ALL_NAV_ITEMS.filter((i) => i.href === '/sample-edition-board')).toEqual([sample]);
    const chats = ALL_NAV_ITEMS.filter((i) => i.href === '/chats');
    expect(chats.map((i) => i.name)).toEqual(['Chats']);
    const signIn = ALL_NAV_ITEMS.filter((i) => i.href === '/admin/company-sign-in');
    expect(signIn.map((i) => i.name)).toEqual(['Company sign-in']);
    // The base menu is the same but for the one item (an edition build's
    // own items left out: the sample replaced them).
    vi.doUnmock('./edition');
    vi.resetModules();
    const base = await import('./layout/nav-items');
    expect(ALL_NAV_ITEMS.filter((i) => i !== sample).map((i) => i.href)).toEqual(
      base.ALL_NAV_ITEMS.map((i) => i.href).filter((h) => !EDITION_PATHS.has(h)),
    );
  });
});
