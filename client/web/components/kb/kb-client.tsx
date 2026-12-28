'use client';

import { useEffect, useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Pencil, Search } from 'lucide-react';
import { Badge } from '@mantle/web-ui/ui/badge';
import { Button } from '@mantle/web-ui/ui/button';
import { Input } from '@mantle/web-ui/ui/input';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { EmptyState } from '@/components/layout/empty-state';
import { useShellWorkspaces } from '@/components/workspaces/use-shell-workspaces';
import { kbHref, type KbEntry, type KbHome, type KbPlace } from '@/lib/kb';
import { workspaceLabel } from '@/lib/workspaces';
import { Crumbs, KbArticleView } from './kb-article';
import { KbEditor, KbEditorActions } from './kb-editor';
import { KbFrame } from './kb-frame';
import { KbHomeView } from './kb-home';
import { KbItemBody } from './kb-item';
import type { KbHref } from './kb-parts';
import { KbSectionView } from './kb-section';
import { useKbChange, useKbHome, useKbSearch, useKbSection, useKbs } from './use-kb';

type Place = { workspace: string } & Required<KbPlace>;

/** The knowledge base of one workspace of this box, at the place its address
 *  names. */
export function KbClient({ place }: { place: Place }) {
  const kbs = useKbs();
  const info = useShellWorkspaces();
  // The names the switcher uses ("Only you" for a private one).
  const list = (kbs.data ?? []).map((k) => {
    const held = info?.workspaces.find((w) => w.id === k.id);
    return held ? { ...k, name: workspaceLabel(held) } : k;
  });
  return <Kb key={place.workspace} place={place} kbs={list} />;
}

const Loading = () => (
  <div className="flex justify-center py-20">
    <Spinner />
  </div>
);

const Unread = ({ title, onRetry }: { title: string; onRetry: () => void }) => (
  <EmptyState
    icon={BookOpen}
    title={title}
    description="It may have moved, or you may not have access to it. Try again in a moment."
    action={<Button onClick={onRetry}>Try again</Button>}
  />
);

function Kb({ place, kbs }: { place: Place; kbs: readonly KbEntry[] }) {
  const { workspace } = place;
  const router = useRouter();
  const formId = useId();
  const home = useKbHome(workspace);
  const change = useKbChange(workspace);
  const href: KbHref = (to) => kbHref(workspace, to);
  const settings = home.data?.settings;
  const editing = place.edit && !!settings;
  const toHome = () => router.push(href());

  return (
    <KbFrame
      kbs={kbs}
      workspace={workspace}
      place={[place.edit, place.section, place.item?.id].join(':')}
      actions={
        editing ? (
          <KbEditorActions form={formId} pending={change.isPending} onCancel={toHome} />
        ) : (
          settings &&
          settings.sections.length > 0 && (
            <>
              {!settings.on && <Badge variant="outline">Off: only Moderators see it</Badge>}
              <Button variant="outline" size="sm" onClick={() => router.push(href({ edit: true }))}>
                <Pencil aria-hidden />
                Edit layout
              </Button>
            </>
          )
        )
      }
    >
      {home.isPending ? (
        <Loading />
      ) : !home.data ? (
        <Unread title="Could not read the knowledge base" onRetry={() => void home.refetch()} />
      ) : editing ? (
        <KbEditor
          home={home.data}
          settings={settings}
          form={formId}
          change={change}
          onDone={toHome}
        />
      ) : place.item ? (
        <Article home={home.data} place={{ ...place, item: place.item }} href={href} />
      ) : place.section ? (
        <Section home={home.data} section={place.section} href={href} />
      ) : (
        <Home home={home.data} q={place.q} href={href} />
      )}
    </KbFrame>
  );
}

const nameOf = (home: KbHome) => home.title || home.workspace.name;

/** The words in the search box, and the search the address holds: it follows
 *  the box a moment later, and the box follows Back. */
function useSearchBox(q: string, onSearch: (q: string) => void) {
  const [text, setText] = useState(q);
  const [seen, setSeen] = useState(q);
  if (seen !== q) {
    setSeen(q);
    if (text.trim() !== q) setText(q);
  }
  const words = text.trim();
  useEffect(() => {
    if (words === q) return;
    const t = setTimeout(() => onSearch(words), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the words start the wait, not a new callback
  }, [words, q]);
  return [text, setText] as const;
}

function Home({ home, q, href }: { home: KbHome; q: string; href: KbHref }) {
  const router = useRouter();
  const [text, setText] = useSearchBox(q, (next) =>
    router.replace(href({ q: next }), { scroll: false }),
  );
  const found = useKbSearch(home.workspace.id, q);
  return (
    <KbHomeView
      home={home}
      href={href}
      search={{
        text,
        onText: setText,
        hits: q ? (found.data ?? null) : null,
        state: !q
          ? 'ready'
          : found.isError
            ? 'failed'
            : found.isFetching && !found.isRefetching
              ? 'busy'
              : 'ready',
      }}
      empty={
        <EmptyState
          icon={BookOpen}
          title="No knowledge base yet"
          description={
            home.moderator
              ? `Show the pages, files and presents of ${home.workspace.name} in sections people can find their way in. They stay in their folders.`
              : 'A Moderator of this workspace can make one.'
          }
          action={
            home.moderator && (
              <Button onClick={() => router.push(href({ edit: true }))}>
                Make the knowledge base
              </Button>
            )
          }
        />
      }
    />
  );
}

function Section({ home, section, href }: { home: KbHome; section: string; href: KbHref }) {
  const { data, isPending, refetch } = useKbSection(home.workspace.id, section);
  if (isPending) return <Loading />;
  if (!data) return <Unread title="Could not read this section" onRetry={() => void refetch()} />;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <Crumbs trail={[{ label: nameOf(home), href: href() }]} />
        <SearchFrom href={href} />
      </div>
      <KbSectionView data={data} href={href} />
    </>
  );
}

function Article({
  home,
  place,
  href,
}: {
  home: KbHome;
  place: Place & { item: NonNullable<Place['item']> };
  href: KbHref;
}) {
  const section = useKbSection(home.workspace.id, place.section);
  // The menu comes with the item, not after it.
  if (place.section && section.isPending) return <Loading />;
  return (
    <KbArticleView
      title={nameOf(home)}
      section={section.data ?? null}
      item={place.item}
      href={href}
      search={<SearchFrom href={href} />}
    >
      <KbItemBody item={place.item} href={href} />
    </KbArticleView>
  );
}

/** The search from a section or an item: Enter shows what it finds on the
 *  front page. */
function SearchFrom({ href }: { href: KbHref }) {
  const router = useRouter();
  const [text, setText] = useState('');
  return (
    <form
      role="search"
      className="relative w-full @xl:max-w-64"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) router.push(href({ q: text.trim() }));
      }}
    >
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search"
        aria-label="Search this knowledge base"
        className="pl-9"
      />
    </form>
  );
}
