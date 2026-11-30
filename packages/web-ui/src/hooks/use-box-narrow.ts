'use client';

import { useLayoutEffect, useState } from 'react';

/**
 * Whether a box is narrower than `need` px: the room a layout GETS, not the
 * window's width (T7). The side columns of the shell can leave a wide window's
 * content narrow, so a layout that asks the window picks the wrong shape.
 *
 * Measured before the first paint (a layout effect) and on each resize of the
 * box. null until the box is there. Pass the returned setter as the box's
 * `ref` (or a panel group's `elementRef`).
 */
export function useBoxNarrow(need: number) {
  const [box, setBox] = useState<HTMLElement | null>(null);
  const [narrow, setNarrow] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    if (!box) return;
    const read = () => setNarrow(box.getBoundingClientRect().width < need);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(box);
    return () => watch.disconnect();
  }, [box, need]);
  return [setBox, narrow] as const;
}
