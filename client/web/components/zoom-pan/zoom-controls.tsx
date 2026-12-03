'use client';

import { ZoomIn, ZoomOut } from 'lucide-react';
import { cn } from '@mantle/web-ui/lib/utils';
import { Button } from '@mantle/web-ui/ui/button';
import { ZOOM_STEP, type ZoomView } from '@/lib/zoom-pan';

/**
 * The zoom bar of a picture viewer, text buttons left of the icon group (the
 * one layout): Fit (fit to screen, the view a picture opens at, so it is
 * also the reset), 100% (one picture pixel to one css px), then zoom out,
 * the size (in the picture's own pixels: 100% is actual size) and zoom in. `children`: a viewer's own
 * buttons after these (the lightbox's "open original").
 */
export function ZoomControls({
  view,
  zoomAt,
  fit,
  actualSize,
  oneToOne,
  className,
  children,
}: {
  view: ZoomView;
  zoomAt: (want: number) => void;
  fit: () => void;
  actualSize: () => void;
  /** The scale of one picture pixel to one css px; null while the
   *  picture's own size is not known (100% waits, no percent shows). */
  oneToOne: number | null;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex items-center gap-1 rounded-lg border border-border bg-background/90 p-1 shadow-lg',
        className,
      )}
      // A press on the bar is not a pan of the picture under it.
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        title="Fit to screen, the reset (0)"
        onClick={fit}
      >
        Fit
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        title="Actual size (1)"
        disabled={oneToOne === null}
        onClick={actualSize}
      >
        100%
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Zoom out"
        title="Zoom out (-)"
        onClick={() => zoomAt(view.scale / ZOOM_STEP)}
      >
        <ZoomOut aria-hidden />
      </Button>
      <span
        className="w-12 text-center text-xs tabular-nums text-muted-foreground"
        aria-live="polite"
      >
        {oneToOne === null ? '' : `${Math.round((view.scale / oneToOne) * 100)}%`}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Zoom in"
        title="Zoom in (+)"
        onClick={() => zoomAt(view.scale * ZOOM_STEP)}
      >
        <ZoomIn aria-hidden />
      </Button>
      {children}
    </div>
  );
}
