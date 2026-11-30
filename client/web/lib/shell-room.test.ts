import { describe, expect, it } from 'vitest';

import { NAV_W_MIN } from './nav-width';
import { CONTENT_MIN, RAIL_W, shellRoom } from './shell-room';

const at = (window: number, nav: number, activity: number, dock: number) =>
  shellRoom({ window, wide: true, nav, navCollapsed: false, activity, dock });

describe('shellRoom', () => {
  it('leaves every column in its place when the content has its room', () => {
    expect(at(1920, 256, 320, 480)).toEqual({
      navOpen: 256,
      navRail: 256,
      activityFits: true,
      activityMax: 1920 - CONTENT_MIN - 480 - NAV_W_MIN,
      dockCovers: false,
    });
  });

  it('narrows the nav for an open Activity before Activity gives way', () => {
    // Nav 256 + Activity 320 at 1200 left 624 px: a nav of 200 leaves 680.
    const r = at(1200, 256, 320, 0);
    expect(r.navOpen).toBe(NAV_W_MIN);
    expect(r.activityFits).toBe(true);
    expect(1200 - r.navOpen - 320).toBe(CONTENT_MIN);
  });

  it('keeps the docked assistant beside the content at 1440, Activity as its rail', () => {
    // The audit's case: 1440 - 256 - 320 - 480 left 384 px.
    const r = at(1440, 256, 320, 480);
    expect(r.activityFits).toBe(false);
    expect(r.dockCovers).toBe(false);
    expect(r.navRail).toBe(1440 - CONTENT_MIN - RAIL_W - 480);
    expect(1440 - r.navRail - RAIL_W - 480).toBe(CONTENT_MIN);
  });

  it('lets the docked columns cover the content when even the narrowed nav is not enough', () => {
    const r = at(1280, 256, 320, 480);
    expect(r.navRail).toBe(NAV_W_MIN);
    expect(r.dockCovers).toBe(true);
    expect(r.activityFits).toBe(false);
  });

  it('stops an Activity drag where it would no longer fit', () => {
    const r = at(1366, 256, 320, 0);
    expect(r.activityFits).toBe(true);
    expect(r.activityMax).toBe(1366 - CONTENT_MIN - NAV_W_MIN);
    expect(at(1366, 256, r.activityMax, 0).activityFits).toBe(true);
    expect(at(1366, 256, r.activityMax + 1, 0).activityFits).toBe(false);
  });

  it('counts no Activity for a login without one', () => {
    const member = at(1280, 256, 0, 480);
    expect(member.activityFits).toBe(true);
    expect(member.dockCovers).toBe(true);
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
    expect(tablet.navRail).toBe(NAV_W_MIN);
    expect(tablet.activityFits).toBe(true);
    expect(tablet.dockCovers).toBe(false);
    const collapsed = shellRoom({
      window: 1024,
      wide: true,
      nav: RAIL_W,
      navCollapsed: true,
      activity: 0,
      dock: 0,
    });
    expect(collapsed.navOpen).toBe(RAIL_W);
    expect(collapsed.navRail).toBe(RAIL_W);
    expect(collapsed.dockCovers).toBe(false);
  });
});
