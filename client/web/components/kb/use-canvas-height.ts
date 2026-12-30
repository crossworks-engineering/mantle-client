import { useEffect, useState, type RefObject } from 'react';

/** A canvas may name any number: no box grows past this. */
const TALLEST = 20_000;
/** At one width a canvas settles in this many steps: a scroll bar that goes,
 *  a picture that comes late. */
const STEPS = 3;
/** After the box changes size, the canvas lays itself out before it is asked. */
const SETTLE_MS = 150;

/** `grew`: the steps taken at this width. `follows`: the canvas is always
 *  taller than its frame, so it has no height of its own. */
export type CanvasHeight = { height: number; width: number; grew: number } | 'follows' | null;

/** The box's next height, from what the canvas answered at this width. At one
 *  width a box only grows, so the two can never chase each other. */
export function nextCanvasHeight(now: CanvasHeight, answer: unknown, width: number): CanvasHeight {
  if (now === 'follows' || typeof answer !== 'number' || !Number.isFinite(answer)) return now;
  const height = Math.min(Math.max(0, Math.ceil(answer)), TALLEST);
  if (now?.width !== width) return { height, width, grew: 0 };
  if (height <= now.height) return now;
  const grew = now.grew + 1;
  if (now.height > 0 && (grew > STEPS || height > now.height * 1.5)) return 'follows';
  return { height, width, grew };
}

/**
 * How tall a running canvas is with nothing left to scroll, so its box can be
 * that tall and the page scrolls, not the canvas. The frame is sealed, so it
 * is asked (`height`, the brain's canvas-frame-html.ts), when it starts and
 * when its box changes size. Null: it has no height of its own, or its box
 * is older than the question.
 */
export function useCanvasHeight(
  frame: RefObject<HTMLIFrameElement | null>,
  box: RefObject<HTMLElement | null>,
  /** The canvas runs. */
  up: boolean,
): number | null {
  const [tall, setTall] = useState<CanvasHeight>(null);
  useEffect(() => {
    const el = box.current;
    if (!up || !el) return;
    const ask = () => {
      // In full screen it has the screen's width, not the box's.
      if (document.fullscreenElement) return;
      frame.current?.contentWindow?.postMessage({ v: 1, kind: 'height' }, '*');
    };
    const onMessage = (e: MessageEvent) => {
      const m = e.data as { v?: unknown; kind?: unknown; height?: unknown } | null;
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      if (m?.v !== 1 || m.kind !== 'height.res') return;
      setTall((now) => nextCanvasHeight(now, m.height, el.clientWidth));
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sized = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(ask, SETTLE_MS);
    });
    window.addEventListener('message', onMessage);
    sized.observe(el);
    ask();
    return () => {
      window.removeEventListener('message', onMessage);
      sized.disconnect();
      clearTimeout(timer);
      setTall(null);
    };
  }, [frame, box, up]);
  return tall && tall !== 'follows' && tall.height > 0 ? tall.height : null;
}
