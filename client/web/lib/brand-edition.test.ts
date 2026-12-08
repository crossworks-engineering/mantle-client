import { afterEach, describe, expect, it, vi } from 'vitest';

/** The product name hook of the edition slot (docs/editions.md): a box with
 *  no site name falls back to the edition's name. */
describe('FALLBACK_NAME from the edition slot', () => {
  afterEach(() => {
    vi.doUnmock('@mantle/web-ui/edition');
    vi.resetModules();
  });

  it("is a sample edition's product name when the slot holds one", async () => {
    vi.resetModules();
    vi.doMock('@mantle/web-ui/edition', () => ({
      EDITION: {
        productName: 'Sample Edition',
        marks: {
          icon: '/brand/mantleos-icon.svg',
          wordmark: '/brand/mantleos-logo.svg',
          stacked: '/brand/mantleos-logo-stacked.svg',
        },
        navGroups: [],
        navItems: [],
        openPaths: [],
      },
    }));
    const { FALLBACK_NAME, brandTitle } = await import('./brand');
    expect(FALLBACK_NAME).toBe('Sample Edition');
    expect(
      brandTitle({
        siteName: null,
        peerName: null,
        logoVersion: null,
        logoDarkVersion: null,
        productName: null,
      }),
    ).toBe('Sample Edition');
  });
});
