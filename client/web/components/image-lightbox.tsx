'use client';

import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { cn } from '@mantle/web-ui/lib/utils';
import { Button } from '@mantle/web-ui/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@mantle/web-ui/ui/dialog';
import { ZoomControls } from '@/components/zoom-pan/zoom-controls';
import { transformOf, useZoomPan } from '@/components/zoom-pan/use-zoom-pan';

/**
 * Fullscreen image viewer for INLINE CONTENT images — chat replies, forum
 * posts, and page reading. Click an image → big-screen modal; zoom and pan
 * as every picture viewer does (components/zoom-pan/use-zoom-pan.ts: the
 * wheel, a trackpad or touch pinch, a drag, a double click, the keys and the
 * zoom bar with Fit and 100%); Escape or the close button exits.
 *
 * `ZoomableImages` wraps a block of rendered content; `LightboxImages`
 * attaches to an existing scroller by ref. Both share ONE predicate
 * (`lightboxTarget`): a real, LOADED <img> of content size (≥40px) that is
 * NOT inside a link — a linked image keeps its navigation — and not under a
 * `data-no-lightbox` ancestor. The zoom-in cursor is set from the same
 * predicate on hover, so the affordance can never disagree with the behavior.
 *
 * The viewer works on a COPY of volatile sources: blob: URLs belong to the
 * component that minted them (team-surface images revoke on unmount), so the
 * bytes are re-fetched into the lightbox's own object URL. The clicked
 * element's computed CSS filter and background ride along too — a drawing
 * embed shown dark-inverted must zoom dark-inverted.
 */

type LightboxImage = {
  src: string;
  alt: string;
  /** Computed styles copied from the clicked element (draw embeds: dark-mode
   *  invert filter and the white mat). */
  filter?: string;
  background?: string;
};

/** The ONE decision of what is lightbox-able. Not-yet-loaded images are
 *  excluded (their rendered size is meaningless); linked images keep their
 *  link. */
function lightboxTarget(t: EventTarget | null): HTMLImageElement | null {
  const el = t instanceof HTMLImageElement ? t : null;
  if (!el || !el.complete || el.naturalWidth === 0) return null;
  if (el.width < 40 || el.height < 40) return null;
  if (el.closest('a, [data-no-lightbox]')) return null;
  return el;
}

function imageFrom(el: HTMLImageElement): LightboxImage {
  const style = getComputedStyle(el);
  return {
    src: el.currentSrc || el.src,
    alt: el.alt || '',
    ...(style.filter && style.filter !== 'none' ? { filter: style.filter } : {}),
    ...(style.backgroundColor && style.backgroundColor !== 'rgba(0, 0, 0, 0)'
      ? { background: style.backgroundColor }
      : {}),
  };
}

/** Cursor affordance from the SAME predicate as the click — set lazily on
 *  hover (rendered size is only knowable then), cleared when disqualified. */
function hoverCursor(e: Event) {
  if (!(e.target instanceof HTMLImageElement)) return;
  e.target.style.cursor = lightboxTarget(e.target) ? 'zoom-in' : '';
}

export function ZoomableImages({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const [image, setImage] = useState<LightboxImage | null>(null);

  const onClickCapture = (e: React.MouseEvent) => {
    const el = lightboxTarget(e.target);
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    setImage(imageFrom(el));
  };

  return (
    <div
      className={className}
      onClickCapture={onClickCapture}
      onMouseOverCapture={(e) => hoverCursor(e.nativeEvent)}
    >
      {children}
      <ImageLightbox image={image} onClose={() => setImage(null)} />
    </div>
  );
}

/** Ref-attach variant for surfaces whose scroller already exists (the chat
 *  threads): hooks capture-phase click + hover listeners on the container and
 *  renders only the dialog — zero layout impact. */
export function LightboxImages({
  containerRef,
}: {
  containerRef: React.RefObject<HTMLElement | null>;
}) {
  const [image, setImage] = useState<LightboxImage | null>(null);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const onClick = (e: MouseEvent) => {
      const el = lightboxTarget(e.target);
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      setImage(imageFrom(el));
    };
    node.addEventListener('click', onClick, true);
    node.addEventListener('mouseover', hoverCursor, true);
    return () => {
      node.removeEventListener('click', onClick, true);
      node.removeEventListener('mouseover', hoverCursor, true);
    };
  }, [containerRef]);

  return <ImageLightbox image={image} onClose={() => setImage(null)} />;
}

export function ImageLightbox({
  image,
  onClose,
}: {
  image: LightboxImage | null;
  onClose: () => void;
}) {
  // The viewer's own copy of a volatile source: blob: URLs are revoked by
  // whoever minted them (possibly while this dialog is open), so re-fetch
  // the bytes — still alive at click time — into an owned URL.
  const [display, setDisplay] = useState<LightboxImage | null>(null);
  useEffect(() => {
    if (!image) {
      setDisplay(null);
      return;
    }
    if (!image.src.startsWith('blob:')) {
      setDisplay(image);
      return;
    }
    let own: string | null = null;
    let live = true;
    fetch(image.src)
      .then((r) => r.blob())
      .then((b) => {
        own = URL.createObjectURL(b);
        if (live) setDisplay({ ...image, src: own });
      })
      // Source already gone — show it anyway; it may still be cached.
      .catch(() => live && setDisplay(image));
    return () => {
      live = false;
      if (own) URL.revokeObjectURL(own);
    };
  }, [image]);

  // The picture's own pixels, for 100%: known when it has loaded. It sits at
  // most at its own size at fit (`max-h-full max-w-full`: scale-down).
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => setNatural(null), [image]);
  // Zoom and pan: the one hook of the picture viewers. Fresh every open: a
  // drag cut by Escape leaves no pointer behind.
  const zoom = useZoomPan({ natural, mode: 'scale-down', resetKey: image });

  /** "Open original": data:/blob: sources can't be navigated to top-frame,
   *  so hand the browser an owned object URL instead. */
  const openOriginal = async () => {
    const src = display?.src;
    if (!src) return;
    if (/^(data|blob):/.test(src)) {
      try {
        const blob = await (await fetch(src)).blob();
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener,noreferrer');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } catch {
        // Source gone — nothing sane to open.
      }
    } else {
      window.open(src, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <Dialog open={image !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="h-dvh max-h-none w-screen max-w-none gap-0 overflow-hidden rounded-none border-0 bg-background/95 p-0"
        // Load-bearing for the WRAPPER variant: the portal's React events
        // still propagate through the component tree to onClickCapture, and
        // without this a click on the zoomed image would re-open it.
        data-no-lightbox
      >
        <DialogTitle className="sr-only">{image?.alt || 'Image'}</DialogTitle>
        <div
          ref={zoom.viewportRef}
          className={cn(
            'relative flex h-full w-full touch-none select-none items-center justify-center overflow-hidden',
            zoom.view.scale > 1.01 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in',
          )}
          {...zoom.viewportProps}
        >
          {display && (
            // eslint-disable-next-line @next/next/no-img-element -- arbitrary content bytes; next/image can't optimize them
            <img
              src={display.src}
              alt={display.alt}
              draggable={false}
              onLoad={(e) =>
                setNatural({
                  width: e.currentTarget.naturalWidth,
                  height: e.currentTarget.naturalHeight,
                })
              }
              className="max-h-full max-w-full object-contain"
              style={{
                ...transformOf(zoom.view, zoom.gesturing),
                // The source element's presentation travels with the bytes:
                // a dark-inverted drawing embed must zoom dark-inverted, and
                // a matted drawing keeps its mat.
                filter: display.filter,
                backgroundColor: display.background,
              }}
            />
          )}
        </div>
        <ZoomControls
          className="absolute bottom-4 left-1/2 -translate-x-1/2"
          view={zoom.view}
          zoomAt={(s) => zoom.zoomAt(s)}
          fit={zoom.fit}
          actualSize={zoom.actualSize}
          oneToOne={zoom.oneToOne}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Open original in a new tab"
            title="Open original in a new tab"
            onClick={() => void openOriginal()}
          >
            <ExternalLink aria-hidden />
          </Button>
        </ZoomControls>
      </DialogContent>
    </Dialog>
  );
}
