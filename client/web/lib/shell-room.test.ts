import { describe, expect, it } from 'vitest';

import { NAV_W_MIN } from './nav-width';
import { CONTENT_MIN, RAIL_W, shellRoom } from './shell-room';

const at = (window: number, nav: number, activity: number, assistant: number, help = 0) =>
  shellRoom({ window, wide: true, nav, navCollapsed: false, activity, assistant, help });

describe('shellRoom', () => {
  it('leaves every column in its place when the content has its room', () => {
    const r = at(1920, 256, 320, 480);
    expect([r.navOpen, r.navRail, r.activityFits, r.assistantCovers, r.helpCovers]).toEqual([
      256,
      256,
      true,
      false,
      false,
    ]);
  });

  it('narrows the nav for an open Activity before Activity gives way', () => {
    // Nav 256 + Activity 320 at 1200 left 624 px: a nav of 200 leaves 680.
    const r = at(1200, 256, 320, 0);
    expect(r.navOpen).toBe(NAV_W_MIN);
    expect(r.activityFits).toBe(true);
    expect(1200 - r.navOpen - 320).toBe(CONTENT_MIN);
    // A nav drag stops where Activity would no longer fit.
    expect(r.navOpenMax).toBe(NAV_W_MIN);
  });

  it('keeps the docked assistant beside the content at 1440, Activity as its rail', () => {
    // The audit's case: 1440 - 256 - 320 - 480 left 384 px.
    const r = at(1440, 256, 320, 480);
    expect(r.activityFits).toBe(false);
    expect(r.assistantCovers).toBe(false);
    expect(r.navRail).toBe(1440 - CONTENT_MIN - RAIL_W - 480);
    expect(1440 - r.navRail - RAIL_W - 480).toBe(CONTENT_MIN);
  });

  it('narrows the assistant, then lets it cover the content below its least width', () => {
    const r = at(1280, 256, 320, 480);
    expect(r.navRail).toBe(NAV_W_MIN);
    expect(r.assistantCovers).toBe(false);
    expect(r.assistantWidth).toBe(1280 - NAV_W_MIN - RAIL_W - CONTENT_MIN);
    expect(r.activityFits).toBe(false);
    // Covering, the assistant takes no column: Activity open still fits.
    const c = at(1200, 256, 320, 480);
    expect(c.assistantCovers).toBe(true);
    expect(c.activityFits).toBe(true);
  });

  it('gives the help column way first, so the assistant keeps its column', () => {
    const r = at(1600, 256, 320, 480, 352);
    expect(r.assistantCovers).toBe(false);
    expect(r.helpCovers).toBe(true);
    // A covering help column takes no column from an open Activity.
    const wide = at(1920, 256, 320, 700, 352);
    expect(wide.helpCovers).toBe(true);
    expect(wide.activityFits).toBe(true);
    // Nor does it narrow the assistant's drag.
    expect(wide.assistantMaxOpen).toBeGreaterThanOrEqual(700);
  });

  it('stops an Activity or assistant drag where it would no longer fit', () => {
    const r = at(1366, 256, 320, 0);
    expect(r.activityFits).toBe(true);
    expect(r.activityMax).toBe(1366 - CONTENT_MIN - NAV_W_MIN);
    expect(at(1366, 256, r.activityMax, 0).activityFits).toBe(true);
    expect(at(1366, 256, r.activityMax + 1, 0).activityFits).toBe(false);
    const d = at(1440, 256, 320, 480);
    expect(d.assistantMax).toBe(1440 - CONTENT_MIN - NAV_W_MIN - RAIL_W);
    expect(at(1440, 256, 320, d.assistantMax).assistantWidth).toBe(d.assistantMax);
    // Wider than the room (a width saved on a bigger screen): drawn narrower.
    expect(at(1440, 256, 320, 900).assistantWidth).toBe(d.assistantMax);
    expect(at(1440, 256, 320, 900).assistantCovers).toBe(false);
    // Beside an open Activity, and an open help column, the drag stops sooner.
    expect(at(1600, 256, 320, 400).assistantMaxOpen).toBe(1600 - CONTENT_MIN - NAV_W_MIN - 320);
    const h = at(1920, 256, 320, 320, 352);
    expect(h.activityFits).toBe(true);
    expect(h.assistantMaxOpen).toBe(1920 - CONTENT_MIN - NAV_W_MIN - 320 - 352);
    expect(at(1920, 256, 320, h.assistantMaxOpen, 352).activityFits).toBe(true);
  });

  it('counts no Activity for a login without one', () => {
    const member = at(1280, 256, 0, 480);
    expect(member.activityFits).toBe(true);
    expect(member.assistantCovers).toBe(false);
    // Focus mode draws no nav: a drag may use its room too.
    const focus = shellRoom({
      window: 1280,
      wide: true,
      nav: 0,
      navCollapsed: false,
      activity: 0,
      assistant: 480,
      help: 0,
    });
    expect(focus.assistantMax).toBe(1280 - CONTENT_MIN);
  });

  it('narrows only the nav below lg, and leaves a collapsed nav alone', () => {
    const tablet = shellRoom({
      window: 768,
      wide: false,
      nav: 256,
      navCollapsed: false,
      activity: 320,
      assistant: 480,
      help: 0,
    });
    expect(tablet.navRail).toBe(NAV_W_MIN);
    expect(tablet.activityFits).toBe(true);
    expect(tablet.assistantCovers).toBe(false);
    const collapsed = shellRoom({
      window: 1024,
      wide: true,
      nav: RAIL_W,
      navCollapsed: true,
      activity: 0,
      assistant: 0,
      help: 0,
    });
    expect([collapsed.navOpen, collapsed.navRail, collapsed.assistantCovers]).toEqual([
      RAIL_W,
      RAIL_W,
      false,
    ]);
  });
});
