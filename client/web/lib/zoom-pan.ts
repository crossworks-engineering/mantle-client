/**
 * The zoom and pan math of an image viewer, pure, so it is tested without a
 * browser. The view is a scale and a pan (tx, ty, in css px) applied to the
 * picture as it sits at fit: scale 1 with no pan is "fit to screen".
 *
 * Used by the one hook of the viewers (components/zoom-pan/use-zoom-pan.ts):
 * the file viewer (components/zoom-pan/zoom-image.tsx) and the lightbox of
 * content images (components/image-lightbox.tsx).
 */

export type ZoomView = { scale: number; tx: number; ty: number };

/** Fit to screen: the view a picture opens at, and the reset. */
export const FIT_VIEW: ZoomView = { scale: 1, tx: 0, ty: 0 };

/** Zoomed out at most to a quarter of fit. */
export const MIN_SCALE = 0.25;
/** Zoomed in at most this far past fit, and never less than four times the
 *  picture's own pixels (a drawing of 5400 px in a 900 px pane is 100% at
 *  6x: 24x lets a person read the smallest text of its title block). */
const MAX_FIT_SCALE = 8;
const MAX_PIXEL_SCALE = 4;

/** The step of the zoom buttons and keys. */
export const ZOOM_STEP = 1.5;

export function maxScaleFor(oneToOne: number | null): number {
  return Math.max(MAX_FIT_SCALE, (oneToOne ?? 0) * MAX_PIXEL_SCALE);
}

export function clampScale(scale: number, max: number): number {
  return Math.min(max, Math.max(MIN_SCALE, scale));
}

/**
 * Zoom to `want`, keeping the point of the picture under (cx, cy) where it
 * is. (cx, cy) is from the centre of the viewport, which is where the
 * picture's transform origin sits.
 */
export function zoomAt(v: ZoomView, want: number, cx: number, cy: number, max: number): ZoomView {
  const scale = clampScale(want, max);
  const k = scale / v.scale;
  return { scale, tx: cx - (cx - v.tx) * k, ty: cy - (cy - v.ty) * k };
}

export function panBy(v: ZoomView, dx: number, dy: number): ZoomView {
  return { ...v, tx: v.tx + dx, ty: v.ty + dy };
}

/** The zoom factor of one wheel event. A trackpad pinch arrives as a wheel
 *  with ctrlKey (Chromium, Firefox): it steps faster, as a pinch should. */
export function wheelFactor(deltaY: number, ctrlKey: boolean): number {
  return Math.exp(-deltaY * (ctrlKey ? 0.006 : 0.0015));
}

/**
 * How a picture sits in its box at fit:
 *  - `contain` fills the box, larger or smaller than the picture: a picture
 *    shown small copy first, so the copy and the original (other pixel
 *    sizes, one shape) take the same place and the swap does not move;
 *  - `scale-down` is `contain` but never larger than the picture's own
 *    pixels: a small image is not blown up.
 * The CSS `object-fit` of the same names does this in the browser.
 */
export type FitMode = 'contain' | 'scale-down';

type Size = { width: number; height: number };

/** The scale at which one pixel of the picture is one css px (the "100%"
 *  button), from the picture's own size and the box it is fitted in. Null
 *  while either is not known. */
export function oneToOneScale(
  natural: Size | null,
  box: Size | null,
  mode: FitMode,
): number | null {
  if (!natural || !box || natural.width <= 0 || natural.height <= 0) return null;
  if (box.width <= 0 || box.height <= 0) return null;
  const contain = Math.min(box.width / natural.width, box.height / natural.height);
  const shown = mode === 'scale-down' ? Math.min(1, contain) : contain;
  return 1 / shown;
}

/** The view after a key press, or null for a key the viewer does not use. */
export function viewForKey(
  key: string,
  v: ZoomView,
  oneToOne: number | null,
  max: number,
): ZoomView | null {
  if (key === '+' || key === '=') return zoomAt(v, v.scale * ZOOM_STEP, 0, 0, max);
  if (key === '-' || key === '_') return zoomAt(v, v.scale / ZOOM_STEP, 0, 0, max);
  if (key === '0') return FIT_VIEW;
  if (key === '1' && oneToOne) return zoomAt(FIT_VIEW, oneToOne, 0, 0, max);
  return null;
}
