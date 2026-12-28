import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PenTool } from 'lucide-react';
import { SceneViewer, type StoredScene } from '@/components/draw/draw-viewer';
import { ItemHeader } from '@/components/layout/item-header';
import { SurfaceErrorBoundary } from '@mantle/web-ui/ui/error-boundary';
import { sharedQuery } from '@/components/shared/shared-queries';
import { sharedFilePath } from '@/lib/shared-boxes';
import { sharedScene } from '@/lib/shared-scene';
import type { ItemProps } from './shared-item';
import { SharedNone, SharedReadState } from './shared-parts';

/** The box's `draw_get` with `scene`. */
type Drawing = {
  title: string;
  tags: string[];
  summary: string | null;
  scene: StoredScene['scene'];
  file_refs: StoredScene['fileRefs'];
};

/** One shared drawing, read only: the canvas itself, to pan and zoom. */
export function DrawItem({ at, box, id }: ItemProps) {
  const query = useQuery(sharedQuery<Drawing>(at, 'draw_get', { id, scene: true }));
  const drawing = query.data;
  const shown = useMemo(
    () => drawing && sharedScene({ scene: drawing.scene, fileRefs: drawing.file_refs }, box),
    [drawing, box],
  );
  // The viewer asks for stable functions.
  const load = useCallback(() => Promise.resolve(shown ?? {}), [shown]);
  const picture = useCallback((fileId: string) => sharedFilePath(at, fileId, 'raw'), [at]);
  if (!drawing || !shown) return <SharedReadState query={query} boxName={box.name} />;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <ItemHeader
        section="Draw"
        visual={<PenTool className="size-4" aria-hidden />}
        title={drawing.title}
        info={{ description: drawing.summary, tags: drawing.tags }}
        infoLabel="About this drawing"
      />
      <div className="relative min-h-[70vh] flex-1 md:min-h-0">
        {shown.scene?.elements?.length ? (
          <SurfaceErrorBoundary label="this drawing" resetKeys={[id]}>
            <SceneViewer load={load} filePath={picture} linksOut />
          </SurfaceErrorBoundary>
        ) : (
          <SharedNone>Nothing is drawn here yet.</SharedNone>
        )}
      </div>
    </div>
  );
}
