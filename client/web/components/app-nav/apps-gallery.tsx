'use client';

/**
 * The apps Gallery (brain task f06dfc45, phase 1): a calm view of every app the login reads, as cards in one section per folder. It takes the
 * place of the folder tree; the Folders view is one click away and the last
 * view a person picks is kept for them (Jason, 2026-12-22).
 *
 * A card: the app's header (its picture, else its icon on its own tint), its name, two
 * lines of its description and how fresh it is. Click opens the app, running.
 * With no app at all, the screen says so and offers the first step
 * (EmptyState).
 */
import { useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FolderTree, LayoutGrid, Plus, Search } from 'lucide-react';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { useAssetUrl } from '@mantle/web-ui/hooks/use-asset-url';
import { Button } from '@mantle/web-ui/ui/button';
import { Input } from '@mantle/web-ui/ui/input';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { ToggleGroup, ToggleGroupItem } from '@mantle/web-ui/ui/toggle-group';
import { timeAgo } from '@mantle/web-ui/lib/format-datetime';
import { cn } from '@mantle/web-ui/lib/utils';
import type { AppListResponse } from '@mantle/client-types';
import type { TreeSearchResult } from '@mantle/web-ui/types/tree';
import { EmptyState } from '@/components/layout/empty-state';
import { ViewWidthPane, ViewWidthSwitch, useViewWidth } from '@/components/layout/view-width';
import { useListWorkspace } from '@/components/workspaces/use-list-workspace';
import { fetchSearch, treeKey } from '@/components/item-tree/tree-api';
import {
  GALLERY_SECTION_CARDS,
  galleryTags,
  type appCoverPath,
  gallerySections,
  type AppsView,
  type GalleryCard,
  type GallerySection,
  type GalleryListRow,
  type GalleryTreeRow,
} from '@/lib/apps-gallery';
import { AppTile, TINT_CLASSES } from './app-tile';

/** Pages read at most, per list: a box with more apps than this is not one
 *  the Gallery is for (the Folders view pages). */
const MAX_PAGES = 20;

async function readTree(ws: string | null): Promise<GalleryTreeRow[]> {
  const rows: GalleryTreeRow[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < MAX_PAGES; i++) {
    const page: TreeSearchResult = await fetchSearch('apps', '', cursor, {}, 'owner', ws);
    rows.push(...page.items);
    cursor = page.nextCursor;
    if (!cursor) break;
  }
  return rows;
}

async function readList(ws: string | null): Promise<GalleryListRow[]> {
  const rows: GalleryListRow[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const qs = new URLSearchParams({ page: String(page) });
    if (ws) qs.set('ws', ws);
    const res = await apiFetch<AppListResponse>(`/api/apps?${qs}`);
    rows.push(...res.apps);
    if (page * res.pageSize >= res.total || res.apps.length === 0) break;
  }
  return rows;
}

export function AppsGallery({
  onOpen,
  onCreate,
  query: q,
  onQueryChange: setQ,
  view,
  onView,
}: {
  onOpen: (id: string) => void;
  /** The search text: the tree's own (`?q=`), so a link and a switch to
   *  Folders keep it. */
  query: string;
  onQueryChange: (q: string) => void;
  /** The "New app" step; absent where the login may not make one. */
  onCreate?: () => void;
  view: AppsView;
  onView: (v: AppsView) => void;
}) {
  const ws = useListWorkspace();
  // Under the tree's key, so every change the tree refreshes (a move, a
  // rename, a new app) refreshes the Gallery too.
  const tree = useQuery({
    queryKey: [...treeKey('apps'), 'gallery', ws ?? 'all'],
    queryFn: () => readTree(ws),
  });
  const list = useQuery({
    queryKey: ['apps', 'gallery', ws ?? 'all'],
    queryFn: () => readList(ws),
  });

  return (
    <AppsGalleryView
      rows={tree.data ?? NO_ROWS}
      list={list.data ?? NO_LIST}
      state={
        tree.isPending || list.isPending ? (
          <div className="flex justify-center py-16">
            <Spinner />
          </div>
        ) : tree.isError || list.isError ? (
          <p className="py-16 text-center text-sm text-muted-foreground">
            The apps could not be loaded. Try again in a moment.
          </p>
        ) : null
      }
      empty={
        <EmptyState
          icon={LayoutGrid}
          title="No apps yet"
          description="An app is a small tool your team uses every day, like a permit tracker or a timesheet. It keeps its own data and runs here."
          action={
            onCreate ? (
              <Button onClick={onCreate}>
                <Plus />
                Create your first app
              </Button>
            ) : null
          }
          tip={
            <>
              <span className="font-medium">Or ask your agent.</span> With this box connected over
              MCP, say: “Build me a MantleOS app that tracks shift handovers.”
            </>
          }
        />
      }
      onOpen={onOpen}
      onCreate={onCreate}
      query={q}
      onQueryChange={setQ}
      view={view}
      onView={onView}
    />
  );
}
const NO_ROWS: GalleryTreeRow[] = [];
const NO_LIST: GalleryListRow[] = [];

/** The Gallery itself: search, tags, the view switch and the cards. This
 *  box's own apps and a shared workspace's read the same. */
export function AppsGalleryView({
  rows,
  list,
  coverPath,
  state,
  empty,
  foot,
  onOpen,
  onCreate,
  query: q,
  onQueryChange: setQ,
  view,
  onView,
}: {
  rows: GalleryTreeRow[];
  list: GalleryListRow[];
  /** Where a header picture is read, for apps of another box. */
  coverPath?: typeof appCoverPath;
  /** In place of the cards while the apps load, or when they did not. */
  state: ReactNode;
  /** In place of the cards when there is no app at all. */
  empty: ReactNode;
  /** Under the cards. */
  foot?: ReactNode;
  onOpen: (id: string) => void;
  onCreate?: () => void;
  query: string;
  onQueryChange: (q: string) => void;
  view: AppsView;
  onView: (v: AppsView) => void;
}) {
  const [tag, setTag] = useState<string | null>(null);
  const [width, setWidth] = useViewWidth('apps');

  const sections = useMemo(
    () => gallerySections(rows, list, { q, tag }, coverPath),
    [rows, list, q, tag, coverPath],
  );
  const tags = useMemo(() => galleryTags(list), [list]);
  const total = rows.length;

  return (
    <ViewWidthPane id="apps-gallery" width={width} onWidth={setWidth} defaultSize="1152px">
      <div className="scrollbar-thin h-full min-h-0 overflow-y-auto">
        <div
          className={cn(
            'flex w-full flex-col gap-8 px-4 py-8 sm:px-8',
            width === 'centred' && 'mx-auto max-w-6xl',
          )}
        >
          <header className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h1 className="text-3xl font-bold tracking-tight">Apps</h1>
              <div className="flex items-center gap-2">
                {onCreate && total > 0 ? (
                  <Button size="sm" onClick={onCreate}>
                    <Plus />
                    New app
                  </Button>
                ) : null}
                <ViewWidthSwitch width={width} onWidth={setWidth} />
                <AppsViewSwitch view={view} onView={onView} />
              </div>
            </div>
            {total > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full max-w-sm">
                  <Search
                    aria-hidden
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    type="search"
                    aria-label="Search apps"
                    placeholder={`Search ${total} ${total === 1 ? 'app' : 'apps'}`}
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    className="pl-9"
                  />
                </div>
                {tags.length > 1
                  ? [null, ...tags].map((t) => (
                      <Button
                        key={t ?? ''}
                        size="2xs"
                        variant={tag === t ? 'default' : 'outline'}
                        aria-pressed={tag === t}
                        className="rounded-full px-3"
                        onClick={() => setTag(t)}
                      >
                        {t ?? 'All'}
                      </Button>
                    ))
                  : null}
              </div>
            ) : null}
          </header>

          {state ??
            (total === 0 ? (
              empty
            ) : sections.length === 0 ? (
              <p className="py-16 text-center text-sm text-muted-foreground">No app matches.</p>
            ) : (
              <GallerySections
                sections={sections}
                showAll={q.trim() !== '' || tag !== null}
                onOpen={onOpen}
              />
            ))}
          {foot}
        </div>
      </div>
    </ViewWidthPane>
  );
}

/** The cards, one section per folder. `showAll`: a search or a tag is on, so
 *  no section holds cards back. */
export function GallerySections({
  sections,
  showAll,
  onOpen,
}: {
  sections: GallerySection[];
  showAll: boolean;
  onOpen: (id: string) => void;
}) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  return (
    <>
      {sections.map((s) => {
        // The top level has no heading to hold "Show all": it shows all.
        const all = showAll || s.path.length === 0 || open.has(s.key);
        const cards = all ? s.cards : s.cards.slice(0, GALLERY_SECTION_CARDS);
        return (
          <section
            key={s.key}
            aria-label={s.path.join(' / ') || 'Apps'}
            className="flex flex-col gap-4"
          >
            {s.path.length > 0 ? (
              <div className="flex items-baseline justify-between gap-3 border-b pb-2">
                <h2 className="truncate text-lg font-semibold">
                  {s.path.length > 1 ? (
                    <span className="font-normal text-muted-foreground">
                      {s.path.slice(0, -1).join(' / ')} /{' '}
                    </span>
                  ) : null}
                  {s.path[s.path.length - 1]}
                </h2>
                {s.cards.length > cards.length ? (
                  <Button
                    variant="link"
                    size="2xs"
                    onClick={() => setOpen(new Set(open).add(s.key))}
                  >
                    Show all {s.cards.length}
                  </Button>
                ) : null}
              </div>
            ) : null}
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-5">
              {cards.map((c) => (
                <li key={c.id}>
                  <AppCard card={c} onOpen={onOpen} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

/** One app as a card. The whole card opens the app. */
function AppCard({ card, onOpen }: { card: GalleryCard; onOpen: (id: string) => void }) {
  const when = timeAgo(card.updatedAt);
  return (
    // A card, not a row or a kit button: the whole tile is one target that
    // holds a picture and text, which no kit control lays out.
    // eslint-disable-next-line house/no-raw-form-control
    <button
      type="button"
      onClick={() => onOpen(card.id)}
      // The pointer on it says the card opens: the hand, and the card lit in
      // the theme's primary (a shadow alone does not show on a dark theme).
      className="group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-2xl border bg-card text-start text-card-foreground shadow-xs transition-[border-color,box-shadow,translate] duration-150 hover:-translate-y-0.5 hover:border-primary/80 hover:shadow-md hover:ring-2 hover:ring-primary/35 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <AppCover icon={card.icon} color={card.color} cover={card.cover} />
      <span className="flex flex-1 flex-col gap-1 px-4 pt-3 pb-4">
        <span className="truncate font-semibold">{card.title}</span>
        <span
          className={cn(
            'line-clamp-2 min-h-10 text-sm text-muted-foreground',
            !card.blurb && 'italic',
          )}
        >
          {card.blurb ?? 'No description yet.'}
        </span>
        {when ? <span className="mt-2 text-xs text-muted-foreground">Updated {when}</span> : null}
      </span>
    </button>
  );
}

/** The card's header: the app's icon, large, on its own tint (Jason's
 *  pick 2: no model call, so every app looks complete from day one). With a
 *  header picture, the picture takes its place: a wide one fills the header,
 *  any other (a logo) shows whole on the tint. One that does not load leaves
 *  the icon. */
export function AppCover({
  icon,
  color,
  cover,
  className,
}: {
  icon: string | null;
  color: GalleryCard['color'];
  cover: string | null;
  className?: string;
}) {
  const assetUrl = useAssetUrl();
  const src = cover ? assetUrl(cover) : null;
  // By address: a new picture, or a new token, is tried again.
  const [failed, setFailed] = useState<string | null>(null);
  const [shown, setShown] = useState<{ src: string; wide: boolean } | null>(null);
  const up = src !== null && shown?.src === src ? shown : null;
  return (
    <span
      aria-hidden
      className={cn(
        'relative flex aspect-[16/9] w-full items-center justify-center overflow-hidden',
        className,
      )}
    >
      {/* The tint, soft, behind the tile that carries the icon. */}
      <span
        className={cn('absolute inset-0 opacity-60', color ? TINT_CLASSES[color] : 'bg-muted')}
      />
      {up ? null : (
        <AppTile
          icon={icon}
          color={color}
          size="lg"
          className="relative size-16 rounded-2xl shadow-md ring-4 ring-background/70 [&_svg]:size-8 text-3xl"
        />
      )}
      {src && failed !== src ? (
        // eslint-disable-next-line @next/next/no-img-element -- the brain serves it, sized already
        <img
          src={src}
          alt=""
          loading="lazy"
          onLoad={(e) => {
            const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
            setShown({ src, wide: w >= h * 1.4 && w <= h * 2.3 });
          }}
          onError={() => setFailed(src)}
          className={cn(
            'absolute inset-0 size-full',
            up?.wide === false ? 'object-contain p-[6%]' : 'object-cover',
            !up && 'opacity-0',
          )}
        />
      ) : null}
    </span>
  );
}

/** Gallery or Folders: the same switch on both views. */
export function AppsViewSwitch({
  view,
  onView,
}: {
  view: AppsView;
  onView: (v: AppsView) => void;
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={view}
      onValueChange={(v) => v && onView(v as AppsView)}
      aria-label="View"
    >
      <ToggleGroupItem value="gallery" aria-label="Gallery">
        <LayoutGrid />
      </ToggleGroupItem>
      <ToggleGroupItem value="folders" aria-label="Folders">
        <FolderTree />
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
