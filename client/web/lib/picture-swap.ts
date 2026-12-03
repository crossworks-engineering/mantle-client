/**
 * Small copy first, then the original: which picture a viewer shows, pure,
 * so it is tested without a browser.
 *
 * A large picture (a drawing's render is a PNG of several MB) is slow on a
 * far link. The brain serves a small copy of it (`?view=1`, a WebP of 2048
 * px on the long edge). The viewer asks for both at once: it shows the copy
 * when it has come, and the original when it has come, which then stays.
 * The original is never left out: a copy is only shown until it is in.
 */

/** Each picture: not yet loaded (null), loaded (true), or failed (false). */
export type SwapState = { small: boolean | null; full: boolean | null };

export type SwapEvent = 'small-loaded' | 'small-failed' | 'full-loaded' | 'full-failed';

/** What is on screen: nothing yet, the copy, the original, or neither could
 *  load (the caller shows its fallback). */
export type Shown = 'loading' | 'small' | 'full' | 'failed';

/** The start: with no copy asked, the copy counts as failed. */
export function swapStart(hasSmall: boolean): SwapState {
  return { small: hasSmall ? null : false, full: null };
}

export function swapReduce(s: SwapState, e: SwapEvent): SwapState {
  switch (e) {
    case 'small-loaded':
      return { ...s, small: true };
    case 'small-failed':
      return { ...s, small: false };
    case 'full-loaded':
      return { ...s, full: true };
    case 'full-failed':
      return { ...s, full: false };
  }
}

export function shownOf(s: SwapState): Shown {
  if (s.full === true) return 'full';
  if (s.small === true) return 'small';
  // A copy that failed waits for the original; an original that failed
  // after its copy came keeps the copy (a far link that dropped the PNG
  // still shows the drawing). Both failed: the fallback.
  if (s.full === false && s.small === false) return 'failed';
  return 'loading';
}

/** Whether the copy is still in the page: until the original is in. */
export function smallMounted(s: SwapState): boolean {
  return s.small !== false && s.full !== true;
}

/** Image types the brain makes a copy of (packages/files thumbnail.ts,
 *  isThumbable): SVG scales by itself, a GIF would lose its motion. */
const COPYABLE_RE = /^image\/(png|jpe?g|webp|avif|bmp|heic|heif)$/i;

/** An image file at or under this size loads fast enough as it is. */
export const SMALL_FIRST_MIN_BYTES = 1024 * 1024;

/** Whether a viewer asks for the copy of an image file first. A drawing's
 *  render always is (the caller passes true for it). */
export function wantsSmallFirst(f: { mimeType: string; sizeBytes: number }): boolean {
  return (
    COPYABLE_RE.test((f.mimeType || '').split(';')[0]!.trim()) &&
    f.sizeBytes > SMALL_FIRST_MIN_BYTES
  );
}
