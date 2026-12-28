import type { StoredScene } from '@/components/draw/draw-viewer';
import { boxBase, type SharedBox } from './shared-boxes';

/** The shapes a shared drawing may hold. Not `iframe` nor `embeddable`: the
 *  canvas runs what those carry, and another box wrote it. */
const SHAPES = new Set([
  'rectangle',
  'diamond',
  'ellipse',
  'line',
  'arrow',
  'freedraw',
  'text',
  'image',
  'frame',
]);
/** The most pictures of one drawing that load. */
const PICTURES = 200;

type Shape = { type: string; link?: unknown; fileId?: unknown };

/**
 * A drawing of another box, for the canvas of this one: its plain shapes, the
 * files of the pictures it shows, and its links. A link of that box's own
 * (`/pages/<id>`) goes there; one that is not of the web is dropped.
 */
export function sharedScene(
  { scene, fileRefs }: StoredScene,
  box: Pick<SharedBox, 'url'>,
): StoredScene {
  const shapes = (scene?.elements ?? []).filter(
    (e): e is Shape => !!e && SHAPES.has((e as Partial<Shape>).type ?? ''),
  );
  const shown = new Set(shapes.flatMap((e) => (e.type === 'image' ? [e.fileId] : [])));
  return {
    scene: {
      ...scene,
      elements: shapes.map((e) => ({ ...e, link: linkOut(e.link, boxBase(box)) })),
    },
    fileRefs: Object.fromEntries(
      Object.entries(fileRefs ?? {})
        .filter(([id]) => shown.has(id))
        .slice(0, PICTURES),
    ),
  };
}

function linkOut(link: unknown, base: string): string | null {
  if (typeof link !== 'string') return null;
  if (/^\/(?!\/)/.test(link)) return base + link;
  return /^https?:\/\//i.test(link) ? link : null;
}
