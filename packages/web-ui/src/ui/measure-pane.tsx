'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { GripVerticalIcon, LockIcon } from 'lucide-react';

import { cn } from '../lib/utils';
import useMediaQuery from '../hooks/use-media-query';
import { LOCK_ZONE, measureAt, unlockedWidth } from './measure-lock';

/** Tailwind's `md`, the same breakpoint `MasterDetail` uses. */
const DESKTOP = '(min-width: 768px)';

/** Arrow-key resize step. */
const KEY_STEP = 32;

function px(value: string, fallback: number): number {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/**
 * A reading column the reader sets, at the LEFT of whatever room the route has.
 *
 * For reading text: a page. The column starts at the left edge of its room
 * (the page's outline sits there, beside the folders), and its right edge is a
 * handle. The handle keeps its place ON SCREEN: when the room grows on the
 * left (the folders or the nav collapse), the column grows, and the content,
 * which centres itself between the outline and the handle, centres again in
 * the bigger space (owner, 2026-12-11).
 *
 * The handle never comes within `LOCK_ZONE` (16px) of the room's right edge,
 * where the Activity column and its own handle start (it hid behind them). A
 * drag into that zone shows a lock; released there, the column LOCKS: it fills
 * the room, its edge and Activity's edge are one, and Activity's handle moves
 * both. A lock button on that edge unlocks it, with the handle 20px back from
 * the edge. The handle's place and the lock are remembered per `id`.
 *
 * Double-click the handle to reset to the default width.
 *
 * Children own their scrolling (`h-full` column with its own scroller), which
 * is what keeps the handle pinned to the viewport instead of scrolling away
 * with the page.
 *
 * Below `md` there is no handle: a phone has no room to split.
 *
 * A screen that offers its widths as a choice (`ViewWidthPane`) holds the lock
 * itself (`locked`, `onLockedChange`), and turns the measure `off` for a
 * layout that sets its own width. Neither remounts the children.
 */
export function MeasurePane({
  id,
  children,
  defaultSize = '900px',
  minSize = '480px',
  className,
  off = false,
  locked: heldLock,
  onLockedChange,
}: {
  /** Persistence key. Unique per route: two routes sharing one share a width. */
  id: string;
  children: React.ReactNode;
  /** Opening measure. Wide enough for the content's own furniture (an outline
   *  rail, a gutter) on top of the prose. */
  defaultSize?: string;
  minSize?: string;
  className?: string;
  /** No measure and no handle: the children fill the room. */
  off?: boolean;
  /** The lock, where the screen holds it. Without it, the pane keeps its own. */
  locked?: boolean;
  onLockedChange?: (locked: boolean) => void;
}) {
  const isDesktop = useMediaQuery(DESKTOP);
  // The handle's place on screen (px from the window's left edge). Not the
  // `:width` an earlier build kept: that one moved with the room.
  const key = `measure-pane:${id}:edge`;
  const lockKey = `measure-pane:${id}:locked`;
  const fallback = px(defaultSize, 900);
  const min = px(minSize, 480);

  // Reading localStorage in the initializer is hydration-safe here: the first
  // render (server and client both) is `plain` below, which does not depend on
  // `width` or `locked`: the measure itself only shows after `useMediaQuery`
  // resolves in an effect.
  const [edge, setEdge] = useState<number | null>(() => {
    if (typeof window === 'undefined') return null;
    const saved = Number.parseFloat(window.localStorage.getItem(key) ?? '');
    return Number.isFinite(saved) && saved > 0 ? saved : null;
  });
  // Where the room starts on screen: it moves when the folders or the nav
  // collapse, and the column's width follows so the handle stays put.
  const [left, setLeft] = useState<number | null>(null);
  const [ownLock, setOwnLock] = useState<boolean>(
    () => typeof window !== 'undefined' && window.localStorage.getItem(lockKey) === '1',
  );
  const locked = heldLock ?? ownLock;
  const plain = !isDesktop || off;
  // While a drag is in the lock zone: the lock shows on the handle.
  const [lockNear, setLockNear] = useState(false);
  const [dragging, setDragging] = useState(false);

  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);

  useLayoutEffect(() => {
    const el = outerRef.current;
    if (!isDesktop || !el) return;
    const read = () => {
      const l = el.getBoundingClientRect().left;
      setLeft(l);
      // No place saved yet: the default width from where the room starts
      // now, held there on screen from then on.
      setEdge((e) => e ?? l + fallback);
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    window.addEventListener('resize', read);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', read);
    };
  }, [isDesktop, fallback]);

  const width = edge === null || left === null ? fallback : Math.max(min, edge - left);
  const room = () => outerRef.current?.clientWidth ?? Number.POSITIVE_INFINITY;
  // The rendered width, not the stored one: a stored width wider than the room
  // starts a resize from the edge that the reader sees.
  const shown = () => innerRef.current?.offsetWidth ?? width;
  const roomLeft = () => outerRef.current?.getBoundingClientRect().left ?? 0;
  /** Show the column at this width: the handle's place on screen. */
  const setWidth = (w: number) => setEdge(roomLeft() + w);
  const save = (w: number) => window.localStorage.setItem(key, String(Math.round(roomLeft() + w)));
  const lock = (on: boolean) => {
    onLockedChange?.(on);
    if (heldLock !== undefined) return;
    setOwnLock(on);
    if (on) window.localStorage.setItem(lockKey, '1');
    else window.localStorage.removeItem(lockKey);
  };
  /** Take a width the reader asked for: a width, or a lock in the zone. */
  const apply = (wanted: number) => {
    const next = measureAt(wanted, room(), min);
    if (next.lock) {
      lock(true);
      return;
    }
    setWidth(next.width);
    save(next.width);
  };
  const unlock = () => {
    const w = unlockedWidth(room(), min);
    setWidth(w);
    save(w);
    lock(false);
  };

  return (
    <div
      ref={outerRef}
      className={cn('relative h-full min-h-0 w-full', dragging && 'select-none', className)}
      style={dragging ? { cursor: 'col-resize' } : undefined}
      data-measure-locked={plain ? undefined : locked ? 'true' : 'false'}
    >
      <div
        ref={innerRef}
        className="relative h-full min-h-0 w-full"
        // Unlocked, never closer than the lock zone to the room's edge, even
        // when the room shrinks below the saved width.
        style={{
          maxWidth: plain || locked ? 'none' : `min(${width}px, calc(100% - ${LOCK_ZONE}px))`,
        }}
      >
        {children}
        {plain ? null : locked ? (
          // The column's edge is Activity's edge now, and Activity's handle
          // moves both. This button, just inside that edge, splits them.
          <button
            type="button"
            onClick={unlock}
            aria-label="Unlock page width"
            title="Unlock page width: the page and the Activity column resize apart"
            // Narrow, 4 to 20px in from the edge: inside the page's own 24px
            // gutter, clear of the text and of Activity's 4px grab strip.
            className="absolute right-1 top-1/2 z-10 flex h-7 w-4 -translate-y-1/2 items-center justify-center rounded-xs border bg-card text-muted-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LockIcon className="size-3" aria-hidden />
          </button>
        ) : (
          /* The handle. The 1px rule sits ON the column's right edge; the grip
             chip is drawn at rest, per the style guide's "every draggable edge
             shows a grip". The full-height hitbox straddles the rule: 4px
             inside, 12px in the margin, which the lock zone always leaves. */
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Page width"
            aria-valuemin={min}
            aria-valuenow={Math.round(width)}
            tabIndex={0}
            className="group absolute inset-y-0 left-full z-10 -ml-1 w-4 cursor-col-resize outline-none"
            onPointerDown={(e) => {
              drag.current = { pointerId: e.pointerId, startX: e.clientX, startWidth: shown() };
              e.currentTarget.setPointerCapture(e.pointerId);
              setDragging(true);
            }}
            onPointerMove={(e) => {
              if (!drag.current || drag.current.pointerId !== e.pointerId) return;
              const next = measureAt(
                drag.current.startWidth + (e.clientX - drag.current.startX),
                room(),
                min,
              );
              setWidth(next.width);
              setLockNear(next.lock);
            }}
            onPointerUp={(e) => {
              if (!drag.current || drag.current.pointerId !== e.pointerId) return;
              // Recompute, don't read the DOM: the render from the final
              // pointermove may not have painted yet.
              const moved = e.clientX - drag.current.startX;
              const wanted = drag.current.startWidth + moved;
              drag.current = null;
              setDragging(false);
              setLockNear(false);
              // A press with no drag (a click, a double-click's first half)
              // changes nothing: it must not lock a handle that sits at the
              // edge of the zone already.
              if (moved !== 0) apply(wanted);
            }}
            onPointerCancel={() => {
              drag.current = null;
              setDragging(false);
              setLockNear(false);
            }}
            // Reset. `dblclick` arrives after both presses' pointerups, which
            // change nothing (no move), so the reset always lands last.
            onDoubleClick={() => {
              setWidth(fallback);
              window.localStorage.removeItem(key);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') apply(shown() + KEY_STEP);
              else if (e.key === 'ArrowLeft') apply(shown() - KEY_STEP);
              else if (e.key === 'Home') apply(min);
              else if (e.key === 'End') apply(Number.POSITIVE_INFINITY);
              else return;
              e.preventDefault();
            }}
          >
            <div
              className={cn(
                'absolute inset-y-0 left-1 w-px bg-border',
                dragging && 'bg-ring',
                // A 1px line changing colour is not a focus indicator anyone can
                // find. Focused, it also thickens; the grip below rings too.
                'group-hover:bg-ring/50 group-focus-visible:w-0.5 group-focus-visible:bg-ring',
              )}
            />
            {lockNear ? (
              // In the lock zone: release here and the edges become one.
              <div
                data-slot="measure-lock-hint"
                className="absolute left-1 top-1/2 z-10 flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-sm"
              >
                <LockIcon className="size-3.5" aria-hidden />
              </div>
            ) : (
              <div className="absolute left-1 top-1/2 z-10 flex h-4 w-3 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-xs border bg-border group-focus-visible:ring-2 group-focus-visible:ring-ring">
                <GripVerticalIcon className="size-2.5" />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
