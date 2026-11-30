import { describe, expect, it } from 'vitest';

import { NAV_W_MIN } from './nav-width';
import { CONTENT_MIN, RAIL_W, shellRoom } from './shell-room';

describe('shellRoom', () => {
  it('leaves every column in its place when the content has its room', () => {
    expect(
      shellRoom({
        window: 1920,
        wide: true,
        nav: 256,
        navCollapsed: false,
        activity: 320,
        dock: 480,
      }),
    ).toEqual({ nav: 256, activityFits: true, dockCovers: false });
  });

  it('narrows the nav for a docked assistant at 1440, which keeps its place', () => {
    // 1440 - 256 - 56 - 480 left 648 px: the nav gives up 32 px.
    const r = shellRoom({
      window: 1440,
      wide: true,
      nav: 256,
      navCollapsed: false,
      activity: 320,
      dock: 480,
    });
    expect(r.nav).toBe(1440 - CONTENT_MIN - RAIL_W - 480);
    expect(r.dockCovers).toBe(false);
    // Activity open does not fit beside them: its rail, and a drawer on demand.
    expect(r.activityFits).toBe(false);
    expect(1440 - r.nav - RAIL_W - 480).toBeGreaterThanOrEqual(CONTENT_MIN);
  });

  it('lets the docked columns cover the content when even the narrowed nav is not enough', () => {
    const r = shellRoom({
      window: 1280,
      wide: true,
      nav: 256,
      navCollapsed: false,
      activity: 320,
      dock: 480,
    });
    expect(r.nav).toBe(NAV_W_MIN);
    expect(r.dockCovers).toBe(true);
    expect(r.activityFits).toBe(false);
  });

  it('keeps Activity open beside the content while it fits', () => {
    const r = shellRoom({
      window: 1366,
      wide: true,
      nav: 256,
      navCollapsed: false,
      activity: 320,
      dock: 0,
    });
    expect(r).toEqual({ nav: 256, activityFits: true, dockCovers: false });
    const narrow = shellRoom({
      window: 1100,
      wide: true,
      nav: 420,
      navCollapsed: false,
      activity: 320,
      dock: 0,
    });
    expect(narrow.nav).toBe(1100 - CONTENT_MIN - RAIL_W);
    expect(narrow.activityFits).toBe(false);
  });

  it('narrows only the nav below lg, and leaves a collapsed nav alone', () => {
    const tablet = shellRoom({
      window: 768,
      wide: false,
      nav: 256,
      navCollapsed: false,
      activity: 320,
      dock: 480,
    });
    expect(tablet).toEqual({ nav: NAV_W_MIN, activityFits: true, dockCovers: false });
    const collapsed = shellRoom({
      window: 1024,
      wide: true,
      nav: RAIL_W,
      navCollapsed: true,
      activity: 0,
      dock: 0,
    });
    expect(collapsed).toEqual({ nav: RAIL_W, activityFits: true, dockCovers: false });
  });
});
