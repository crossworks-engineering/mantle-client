'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FIT_VIEW,
  maxScaleFor,
  oneToOneScale,
  panBy,
  viewForKey,
  wheelFactor,
  zoomAt as zoomViewAt,
  type FitMode,
  type ZoomView,
} from '@/lib/zoom-pan';

type Size = { width: number; height: number };

/**
 * Zoom and pan of one picture in one viewport: the mouse wheel and a
 * trackpad pinch (ctrl+wheel in Chromium and Firefox, gesture events in
 * Safari), a touch pinch, a drag to pan, a double click to zoom in or back
 * to fit, and the keys + - 0 1. The math is lib/zoom-pan.ts.
 *
 * The caller lays the picture out at fit, centred in the viewport (less
 * `inset` on each side), and applies `transformOf(view)` to it (origin: its
 * centre). `resetKey`: a new picture opens at fit with fresh gesture state.
 */
export function useZoomPan({
  natural,
  mode,
  inset = 0,
  resetKey,
}: {
  /** The picture's own pixels; null while not known (100% waits). */
  natural: Size | null;
  /** How the picture sits at fit (lib/zoom-pan.ts FitMode). */
  mode: FitMode;
  /** The css px between the viewport's edge and the picture's box. */
  inset?: number;
  resetKey: unknown;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  // The viewport's size, for the scale of 100%.
  const [size, setSize] = useState<Size | null>(null);
  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return;
    const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [resetKey]);
  const box = size && {
    width: size.width - 2 * inset,
    height: size.height - 2 * inset,
  };
  const oneToOne = oneToOneScale(natural, box, mode);
  // One state object: scale and pan move together in every gesture.
  const [view, setView] = useState<ZoomView>(FIT_VIEW);
  // True while a gesture owns the transform (a pointer drag or pinch, a
  // wheel burst): no easing then, or the anchor lags behind the cursor.
  const [gesturing, setGesturing] = useState(false);
  const wheelIdle = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Live pointers: refs, so a gesture renders the transform and nothing else.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<{ dist: number; scale: number } | null>(null);
  // A release that moved is a pan, not half of a double click.
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const lastDragEnd = useRef(0);
  const viewRef = useRef(view);
  viewRef.current = view;
  const max = maxScaleFor(oneToOne);
  const maxRef = useRef(max);
  maxRef.current = max;

  // A new picture: fit, and no gesture left over from the last one (a drag
  // cut by Escape never sees its pointerup).
  useEffect(() => {
    setView(FIT_VIEW);
    setGesturing(false);
    pointers.current.clear();
    pinchStart.current = null;
  }, [resetKey]);

  const zoomAt = useCallback((want: number | ((prev: number) => number), cx = 0, cy = 0) => {
    setView((v) =>
      zoomViewAt(v, typeof want === 'function' ? want(v.scale) : want, cx, cy, maxRef.current),
    );
  }, []);

  const fit = useCallback(() => setView(FIT_VIEW), []);
  const actualSize = useCallback(() => {
    if (oneToOne) setView(zoomViewAt(FIT_VIEW, oneToOne, 0, 0, maxRef.current));
  }, [oneToOne]);

  /** A point on screen, from the centre of the viewport. */
  const centerOf = (clientX: number, clientY: number) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return { cx: 0, cy: 0 };
    return { cx: clientX - rect.left - rect.width / 2, cy: clientY - rect.top - rect.height / 2 };
  };

  const burst = () => {
    setGesturing(true);
    if (wheelIdle.current) clearTimeout(wheelIdle.current);
    wheelIdle.current = setTimeout(() => setGesturing(false), 150);
  };

  // Native listeners: React's wheel listener is passive and cannot stop the
  // page from scrolling, and Safari's gesture events have no React prop.
  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return;
    // Safari: a trackpad pinch is a gesture with a scale from its start.
    type Gesture = Event & { scale: number; clientX: number; clientY: number };
    let gestureFrom: number | null = null;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // A pinch the gesture events already zoom is not zoomed twice.
      if (gestureFrom !== null && e.ctrlKey) return;
      const { cx, cy } = centerOf(e.clientX, e.clientY);
      burst();
      zoomAt((s) => s * wheelFactor(e.deltaY, e.ctrlKey), cx, cy);
    };
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gestureFrom = viewRef.current.scale;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      if (gestureFrom === null) return;
      const g = e as Gesture;
      const { cx, cy } = centerOf(g.clientX, g.clientY);
      burst();
      zoomAt(gestureFrom * g.scale, cx, cy);
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    node.addEventListener('gesturestart', onGestureStart);
    node.addEventListener('gesturechange', onGestureChange);
    const onGestureEnd = () => {
      gestureFrom = null;
    };
    node.addEventListener('gestureend', onGestureEnd);
    return () => {
      node.removeEventListener('gestureend', onGestureEnd);
      node.removeEventListener('wheel', onWheel);
      node.removeEventListener('gesturestart', onGestureStart);
      node.removeEventListener('gesturechange', onGestureChange);
      if (wheelIdle.current) clearTimeout(wheelIdle.current);
    };
    // Again when the picture changes: a dialog's viewport exists only while
    // it is open.
  }, [resetKey, zoomAt]);

  const endPointer = (pointerId: number) => {
    pointers.current.delete(pointerId);
    if (pointers.current.size < 2) pinchStart.current = null;
    if (pointers.current.size === 0) setGesturing(false);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    // The primary button only: a right click's pointerup is often eaten by
    // the context menu, which would leave a pointer behind.
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    viewportRef.current?.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    downAt.current = { x: e.clientX, y: e.clientY };
    setGesturing(true);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchStart.current = { dist: Math.hypot(a!.x - b!.x, a!.y - b!.y), scale: view.scale };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinchStart.current) {
      // Touch pinch: the scale by the change of distance, at the midpoint.
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const { cx, cy } = centerOf((a!.x + b!.x) / 2, (a!.y + b!.y) / 2);
      zoomAt(pinchStart.current.scale * (dist / pinchStart.current.dist), cx, cy);
    } else if (pointers.current.size === 1) {
      setView((v) => panBy(v, e.clientX - prev.x, e.clientY - prev.y));
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (downAt.current) {
      const moved = Math.hypot(e.clientX - downAt.current.x, e.clientY - downAt.current.y);
      if (moved > 8) lastDragEnd.current = Date.now();
      downAt.current = null;
    }
    endPointer(e.pointerId);
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    // Two quick nudges inside the double click slop: not a reset.
    if (Date.now() - lastDragEnd.current < 500) return;
    const { cx, cy } = centerOf(e.clientX, e.clientY);
    if (view.scale > 1.01) setView(FIT_VIEW);
    else zoomAt(2.5, cx, cy);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const next = viewForKey(e.key, view, oneToOne, maxRef.current);
    if (!next) return;
    e.preventDefault();
    setView(next);
  };

  return {
    viewportRef,
    view,
    /** The scale of one picture pixel to one css px, or null. */
    oneToOne,
    gesturing,
    zoomAt,
    fit,
    actualSize,
    /** Props for the viewport element. */
    viewportProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: (e: React.PointerEvent) => endPointer(e.pointerId),
      onLostPointerCapture: (e: React.PointerEvent) => endPointer(e.pointerId),
      onDoubleClick,
      onKeyDown,
    },
  };
}

/** The style of the picture for a view: the transform, eased except while
 *  a gesture owns it. */
export function transformOf(view: ZoomView, gesturing: boolean): React.CSSProperties {
  return {
    transform: `translate3d(${view.tx}px, ${view.ty}px, 0) scale(${view.scale})`,
    transition: gesturing ? undefined : 'transform 120ms ease-out',
  };
}
