import { describe, expect, it } from 'vitest';

import { NAV_W_MIN } from './nav-width';
import { CONTENT_MIN, RAIL_W, shellRoom } from './shell-room';

const content = (window: number, r: ReturnType<typeof shellRoom>) =>
  window - r.nav - r.activity - r.dock;

describe('shellRoom', () => {
  it('reserves every column when the content has its room', () => {
    const r = shellRoom({
      window: 1920,
      wide: true,
      nav: 256,
      navCollapsed: false,
      activity: 320,
      dock: 480,
    });
    expect(r).toEqual({
      nav: 256,
      activity: 320,
      dock: 480,
      activityFloats: false,
      dockFloats: false,
    });
  });

  it('keeps the content its least width with the nav, Activity and the assistant open at 1440', () => {
    // The audit's case: 1440 - 256 - 320 - 480 left 384 px.
    const r = shellRoom({
      window: 1440,
      wide: true,
      nav: 256,
      navCollapsed: false,
      activity: 320,
      dock: 480,
    });
    expect(r.activityFloats).toBe(true);
    expect(r.activity).toBe(RAIL_W);
    // The dock sits beside Activity's full width: it floats with it, or
    // Activity would cover it.
    expect(r.dockFloats).toBe(true);
    expect(content(1440, r)).toBeGreaterThanOrEqual(CONTENT_MIN);
  });

  it('floats the dock alone when Activity is a rail and the room is short', () => {
    const r = shellRoom({
      window: 1200,
      wide: true,
      nav: 256,
      navCollapsed: false,
      activity: RAIL_W,
      dock: 480,
    });
    expect(r.activityFloats).toBe(false);
    expect(r.dockFloats).toBe(true);
    expect(content(1200, r)).toBeGreaterThanOrEqual(CONTENT_MIN);
  });

  it('floats the dock too when Activity floating is not enough', () => {
    const r = shellRoom({
      window: 1100,
      wide: true,
      nav: 256,
      navCollapsed: false,
      activity: 320,
      dock: 480,
    });
    expect(r.activityFloats).toBe(true);
    expect(r.dockFloats).toBe(true);
    expect(r.dock).toBe(0);
    expect(content(1100, r)).toBeGreaterThanOrEqual(CONTENT_MIN);
  });

  it('narrows a wide nav first, down to its least width', () => {
    const r = shellRoom({
      window: 1024,
      wide: true,
      nav: 420,
      navCollapsed: false,
      activity: RAIL_W,
      dock: 0,
    });
    expect(r.nav).toBe(1024 - CONTENT_MIN - RAIL_W);
    expect(content(1024, r)).toBe(CONTENT_MIN);
    const tablet = shellRoom({
      window: 768,
      wide: false,
      nav: 256,
      navCollapsed: false,
      activity: RAIL_W,
      dock: 480,
    });
    expect(tablet.nav).toBe(NAV_W_MIN);
  });

  it('leaves a collapsed nav and the columns below lg alone', () => {
    const r = shellRoom({
      window: 900,
      wide: false,
      nav: RAIL_W,
      navCollapsed: true,
      activity: 320,
      dock: 480,
    });
    expect(r).toEqual({
      nav: RAIL_W,
      activity: 320,
      dock: 480,
      activityFloats: false,
      dockFloats: false,
    });
  });

  it('never floats a collapsed Activity rail', () => {
    const r = shellRoom({
      window: 1024,
      wide: true,
      nav: 256,
      navCollapsed: false,
      activity: RAIL_W,
      dock: 480,
    });
    expect(r.activityFloats).toBe(false);
    expect(r.dockFloats).toBe(true);
  });
});
