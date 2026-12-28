import { useQuery } from '@tanstack/react-query';
import { Presentation } from 'lucide-react';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { CanvasSource, useCanvasTools } from '@/app/(app)/present/canvas-tools';
import { ItemHeader } from '@/components/layout/item-header';
import { SharedCanvas } from '@/components/shared/shared-canvas';
import { sharedQuery } from '@/components/shared/shared-queries';
import type { ItemProps } from './shared-item';
import { SharedReadState } from './shared-parts';

/** The box's `present_get`. */
export type SharedPresentDetail = {
  title: string;
  description: string | null;
  summary: string | null;
  tags: string[];
  /** `fill`, or `<width>x<height>`. */
  size: string;
  libs: string[];
  rev: number;
  updated_at: string;
};

/** One shared canvas, live and read only, as the Present screen shows its
 *  own (present-view.tsx). */
export function PresentItem(props: ItemProps) {
  const { at, box, id } = props;
  const query = useQuery(
    sharedQuery<SharedPresentDetail>(at, 'present_get', { id, source: false }),
  );
  if (!query.data) return <SharedReadState query={query} boxName={box.name} />;
  return <CanvasView {...props} canvas={query.data} onReplay={() => void query.refetch()} />;
}

function CanvasView({
  at,
  box,
  id,
  canvas,
  onReplay,
}: ItemProps & { canvas: SharedPresentDetail; onReplay: () => void }) {
  const { tools, showSource, frame } = useCanvasTools({ rev: canvas.rev, onReplay });
  const source = useQuery({
    ...sharedQuery<{ source: string }>(at, 'present_get', { id, source: true }),
    enabled: showSource,
  });
  return (
    <div className="flex h-full min-h-0 flex-col">
      <ItemHeader
        sticky
        section="Present"
        visual={<Presentation className="size-4 text-muted-foreground" aria-hidden />}
        title={canvas.title}
        tools={tools}
        info={{
          description: canvas.description ?? canvas.summary,
          tags: canvas.tags,
          rows: [
            {
              label: 'Size',
              value:
                canvas.size === 'fill'
                  ? 'Fills the view'
                  : `${canvas.size.replace('x', ' × ')}, scaled to fit`,
            },
            ...(canvas.libs.length ? [{ label: 'Libraries', value: canvas.libs.join(', ') }] : []),
            { label: 'Version', value: String(canvas.rev) },
            { label: 'Updated', value: formatDateTime(canvas.updated_at) },
          ],
        }}
        infoLabel="About this canvas"
      />
      <div className="relative min-h-[70vh] flex-1 md:min-h-0">
        {!showSource ? (
          <SharedCanvas at={at} id={id} title={canvas.title} {...frame} />
        ) : source.data ? (
          <CanvasSource>{source.data.source}</CanvasSource>
        ) : (
          <SharedReadState query={source} boxName={box.name} />
        )}
      </div>
    </div>
  );
}
