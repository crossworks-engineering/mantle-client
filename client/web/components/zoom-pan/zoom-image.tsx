'use client';

import { useEffect, useReducer, useState } from 'react';
import { cn } from '@mantle/web-ui/lib/utils';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import type { FitMode } from '@/lib/zoom-pan';
import { shownOf, smallMounted, swapReduce, swapStart } from '@/lib/picture-swap';
import { ZoomControls } from './zoom-controls';
import { transformOf, useZoomPan } from './use-zoom-pan';

type Size = { width: number; height: number };
/** css px between the pane's edge and the picture (Tailwind `inset-4`). */
const INSET = 16;

/**
 * A picture in a pane, with zoom and pan (components/zoom-pan/use-zoom-pan.ts)
 * and, for a large one, its small copy first (lib/picture-swap.ts).
 *
 * With `small`, both pictures are asked for at once. The copy shows when it
 * has come; the original is laid in the same box, unseen, and shown when it
 * has loaded, then the copy goes. Both fill the box at fit (`contain`), so
 * the two pixel sizes take the same place and the swap does not move. With
 * no copy, a picture is never shown larger than its own pixels at fit
 * (`scale-down`).
 *
 * The caller keys it by the picture: a new picture is a new swap.
 *
 * The pane has no scrollbar: a picture larger than it is panned, not
 * scrolled.
 */
export function ZoomImage({
  full,
  small,
  alt,
  onError,
  className,
}: {
  /** The original's URL. */
  full: string;
  /** The small copy's URL, or null to show the original alone. */
  small: string | null;
  alt: string;
  /** Neither picture could load: the caller shows its fallback. */
  onError?: () => void;
  className?: string;
}) {
  const [swap, dispatch] = useReducer(swapReduce, small !== null, swapStart);
  const shown = shownOf(swap);
  const mode: FitMode = small !== null ? 'contain' : 'scale-down';

  // The original's own size, for the 100% button: known when it has loaded.
  const [natural, setNatural] = useState<Size | null>(null);
  // The picture's box is the viewport less INSET a side (`inset-4`).
  const zoom = useZoomPan({ natural, mode, inset: INSET, resetKey: full });

  const failed = shown === 'failed';
  useEffect(() => {
    if (failed) onError?.();
  }, [failed, onError]);

  const imgClass = cn(
    'absolute inset-0 h-full w-full',
    mode === 'contain' ? 'object-contain' : 'object-scale-down',
  );

  return (
    <div
      ref={zoom.viewportRef}
      // Focusable, so the keys + - 0 1 reach it after a click.
      tabIndex={0}
      aria-label={`${alt}. Scroll or pinch to zoom, drag to pan.`}
      className={cn(
        'relative min-h-0 flex-1 touch-none select-none overflow-hidden bg-muted/20 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
        zoom.view.scale > 1.01 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in',
        className,
      )}
      {...zoom.viewportProps}
    >
      <div className="absolute inset-4">
        <div className="absolute inset-0" style={transformOf(zoom.view, zoom.gesturing)}>
          {small !== null && smallMounted(swap) && (
            // eslint-disable-next-line @next/next/no-img-element -- a file's own bytes; next/image cannot optimise them
            <img
              src={small}
              alt={shown === 'small' ? alt : ''}
              aria-hidden={shown !== 'small'}
              draggable={false}
              onLoad={() => dispatch('small-loaded')}
              onError={() => dispatch('small-failed')}
              className={imgClass}
            />
          )}
          {/* eslint-disable-next-line @next/next/no-img-element -- a file's own bytes; next/image cannot optimise them */}
          <img
            src={full}
            alt={shown === 'full' ? alt : ''}
            aria-hidden={shown !== 'full'}
            draggable={false}
            // On a slow link the copy's bytes go first: it is what a person
            // sees first. The original asks at low priority beside it.
            fetchPriority={small !== null ? 'low' : 'auto'}
            decoding="async"
            onLoad={(e) => {
              const img = e.currentTarget;
              setNatural({ width: img.naturalWidth, height: img.naturalHeight });
              dispatch('full-loaded');
            }}
            onError={() => dispatch('full-failed')}
            // Unseen until it has loaded, over the copy in the same box.
            className={cn(imgClass, shown !== 'full' && 'opacity-0')}
          />
        </div>
      </div>
      {shown === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Spinner />
        </div>
      )}
      {shown === 'small' && (
        <span className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-md border border-border bg-background/90 px-2 py-1 text-xs text-muted-foreground">
          <Spinner size={12} label="Loading the full picture" /> Loading the full picture
        </span>
      )}
      {!failed && (
        <ZoomControls
          className="absolute bottom-3 left-1/2 -translate-x-1/2"
          view={zoom.view}
          zoomAt={(s) => zoom.zoomAt(s)}
          fit={zoom.fit}
          actualSize={zoom.actualSize}
          oneToOne={zoom.oneToOne}
        />
      )}
    </div>
  );
}
