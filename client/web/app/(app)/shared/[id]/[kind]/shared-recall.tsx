import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Bot, Map as MapIcon } from 'lucide-react';
import type { RecallMapDetailDTO, RecallNodeDTO } from '@mantle/web-ui/types/recall-v2';
import { apiSend } from '@mantle/web-ui/api-fetch';
import { cn } from '@mantle/web-ui/lib/utils';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { Input } from '@mantle/web-ui/ui/input';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { Switch } from '@mantle/web-ui/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@mantle/web-ui/ui/tabs';
import { useToast } from '@mantle/web-ui/ui/toast';
import { CardKindIcon } from '@/app/(app)/recall/v2/card-list';
import { HeaderPill, ItemHeader } from '@/components/layout/item-header';
import { PaneLoading } from '@/components/layout/pane-loading';
import { NoteMarkdown } from '@/components/note-markdown';
import { sharedQuery } from '@/components/shared/shared-queries';
import { useIsAdminUser } from '@/components/workspaces/use-shell-workspaces';
import { cardKindOf, openCardOf } from '@/lib/recall-v2';
import { boxBase } from '@/lib/shared-boxes';
import { sharedRecallMap } from '@/lib/shared-recall';
import type { ItemProps } from './shared-item';
import { SharedNone, SharedReadState } from './shared-parts';

const RecallGraph = dynamic(
  () => import('@/app/(app)/recall/recall-graph').then((m) => m.RecallGraph),
  { ssr: false, loading: PaneLoading },
);

/** One shared Recall map, read only: its cards or its graph, as the Recall
 *  screen shows its own, and whether the agents here may follow it. */
export function RecallItem(props: ItemProps) {
  const { at, box, id, place, go } = props;
  const query = useQuery(sharedQuery<unknown>(at, 'recall_open', { map: id, cards: true }));
  const map = useMemo(() => sharedRecallMap(query.data), [query.data]);
  if (!query.data) return <SharedReadState query={query} boxName={box.name} />;
  if (!map) return <SharedNone>{box.name} did not send a map.</SharedNone>;
  const open = (card: string) => go({ item: id, card });
  const node = openCardOf(map.nodes, place.card, null).node;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <ItemHeader
        section="Recall"
        visual={<MapIcon className="size-4" aria-hidden />}
        title={map.title}
        badges={
          box.maps?.some((m) => m.id === map.id) ? (
            <HeaderPill>Used by agents here</HeaderPill>
          ) : null
        }
        info={{
          description: map.enterWhen,
          rows: [
            { label: 'Cards', value: map.nodes.length },
            { label: 'Updated', value: formatDateTime(map.updatedAt) },
          ],
        }}
        infoLabel="About this map"
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-2">
        <Tabs
          value={place.graph ? 'graph' : 'cards'}
          onValueChange={(v) => go({ item: id, card: place.card, graph: v === 'graph' })}
        >
          <TabsList>
            <TabsTrigger value="cards">Cards</TabsTrigger>
            <TabsTrigger value="graph">Graph</TabsTrigger>
          </TabsList>
        </Tabs>
        <AcceptSwitch {...props} map={map} />
      </div>
      <div className="min-h-0 flex-1">
        {place.graph ? (
          <RecallGraph
            map={map}
            onEditNode={(n) => open(n.slug)}
            className="h-full rounded-none border-none"
          />
        ) : node ? (
          <div className="grid h-full min-h-0 grid-rows-[minmax(0,2fr)_minmax(0,3fr)] md:grid-cols-[240px_minmax(0,1fr)] md:grid-rows-1">
            <CardList nodes={map.nodes} openSlug={node.slug} onOpen={open} />
            <Card key={node.slug} {...props} map={map} node={node} onOpen={open} />
          </div>
        ) : (
          <SharedNone>This map has no cards.</SharedNone>
        )}
      </div>
    </div>
  );
}

/** An Admin user lets the agents here follow the map, or stops it. The brain
 *  keeps the choice, never a card. */
function AcceptSwitch({ at, box, map }: ItemProps & { map: RecallMapDetailDTO }) {
  const admin = useIsAdminUser();
  const qc = useQueryClient();
  const toast = useToast();
  const accepted = box.maps?.some((m) => m.id === map.id) ?? false;
  const set = useMutation({
    mutationFn: (accept: boolean) =>
      apiSend(`/api/peers/${at.box}`, 'PATCH', { recallMap: { id: map.id, ws: at.ws, accept } }),
    onSuccess: async (_res, accept) => {
      await qc.invalidateQueries({ queryKey: ['shared'], exact: true });
      toast.success(accept ? 'The agents here can use this map now.' : 'Agents no longer use it.');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Could not save.'),
  });
  // Without `maps` this brain cannot keep the choice.
  if (!admin || !box.maps || !at.ws) return null;
  return (
    <label className="flex min-w-0 flex-1 basis-72 items-center gap-2 text-sm">
      <Switch
        checked={set.isPending ? set.variables : accepted}
        disabled={set.isPending}
        onCheckedChange={(on) => set.mutate(on)}
        data-agent-risk="person"
      />
      <Bot className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0">
        Let agents here use this map
        <span className="block text-xs text-muted-foreground">
          They read it live from {box.name}, so a change made there reaches them too.
        </span>
      </span>
    </label>
  );
}

/** A filter box shows once the list is longer than a glance. */
const FILTER_FROM = 8;

function CardList({
  nodes,
  openSlug,
  onOpen,
}: {
  nodes: RecallNodeDTO[];
  openSlug: string;
  onOpen: (slug: string) => void;
}) {
  const [filter, setFilter] = useState('');
  const needle = filter.trim().toLowerCase();
  const shown = nodes.filter((n) => n.title.toLowerCase().includes(needle));
  return (
    <div className="flex min-h-0 flex-col border-b border-border md:border-r md:border-b-0">
      <h2 className="px-3 py-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        {nodes.length} {nodes.length === 1 ? 'card' : 'cards'}
      </h2>
      {nodes.length > FILTER_FROM && (
        <div className="px-2 pb-2">
          <Input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter cards"
            aria-label="Filter cards"
            className="h-8 text-sm"
          />
        </div>
      )}
      <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-2 scrollbar-thin">
        {shown.map((n) => (
          <li key={n.slug}>
            <RowButton
              onClick={() => onOpen(n.slug)}
              aria-current={n.slug === openSlug ? 'true' : undefined}
              className={cn(
                'flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm',
                n.slug === openSlug
                  ? 'bg-accent font-medium text-accent-foreground'
                  : 'text-foreground/90 hover:bg-foreground/[0.06]',
              )}
            >
              <CardKindIcon kind={cardKindOf(n)} className="mt-[0.2rem]" />
              <span className="min-w-0 flex-1 break-words">{n.title}</span>
            </RowButton>
          </li>
        ))}
        {shown.length === 0 && (
          <li className="px-2 py-3 text-xs text-muted-foreground">No card matches.</li>
        )}
      </ul>
    </div>
  );
}

/** One card: when to use it, its text, and where its options lead. */
function Card({
  at,
  box,
  go,
  map,
  node,
  onOpen,
}: ItemProps & {
  map: RecallMapDetailDTO;
  node: RecallNodeDTO;
  onOpen: (slug: string) => void;
}) {
  const query = useQuery(
    sharedQuery<{ body_md?: unknown }>(at, 'recall_go', { map: map.id, target: node.slug }),
  );
  if (!query.data) return <SharedReadState query={query} boxName={box.name} />;
  const body = typeof query.data.body_md === 'string' ? query.data.body_md : '';
  return (
    <div className="min-h-0 overflow-y-auto scrollbar-thin p-4 md:p-6">
      <h2 className="text-lg font-semibold">{node.title}</h2>
      {node.useWhen && (
        <p className="mt-1 text-sm text-muted-foreground">Use when: {node.useWhen}</p>
      )}
      <article className="prose prose-sm dark:prose-invert mt-4 max-w-none prose-accent prose-document">
        {/* No picture loads from a card's text. */}
        <NoteMarkdown content={body} assetPath={noPicture} linkBase={boxBase(box)} />
      </article>
      {node.options.length > 0 && (
        <section className="mt-6 space-y-2">
          <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Options
          </h3>
          {node.options.map((o, i) => (
            <RowButton
              key={i}
              onClick={() => (o.targetMap ? go({ item: o.targetMap }) : onOpen(o.targetSlug))}
              className="flex w-full items-start gap-2 rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-foreground/[0.06]"
            >
              <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0">
                <span className="font-medium">{o.label}</span>
                {o.targetMap && <span className="text-muted-foreground"> (another map)</span>}
                <span className="block text-xs text-muted-foreground">{o.useWhen}</span>
              </span>
            </RowButton>
          ))}
        </section>
      )}
    </div>
  );
}
const noPicture = () => null;
