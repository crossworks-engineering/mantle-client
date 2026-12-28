'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Search } from 'lucide-react';
import { Button } from '@mantle/web-ui/ui/button';
import { Input } from '@mantle/web-ui/ui/input';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { EmptyState } from '@/components/layout/empty-state';
import type { KbHome, KbPlace } from '@/lib/kb';
import { Crumbs, KbArticleView } from './kb-article';
import { KbHomeView } from './kb-home';
import type { KbHref } from './kb-parts';
import { KbSectionView } from './kb-section';
import { useKbHome, useKbSearch, useKbSection, type KbSource } from './use-kb';

type Item = NonNullable<KbPlace['item']>;

/** What differs between this box's own knowledge base and a shared one. */
type Screens = {
  source: KbSource;
  href: KbHref;
  /** Why a read may have failed. */
  unread: string;
  /** An item, drawn from where it is. */
  body: (item: Item) => ReactNode;
  /** The front page of one with nothing in it. */
  empty: (home: KbHome) => ReactNode;
};

/** The screen of a knowledge base its address names: the front page, a
 *  section, or an item in its section. */
export function KbScreens({ place, ...screens }: Screens & { place: Required<KbPlace> }) {
  const home = useKbHome(screens.source);
  if (home.isPending) return <Loading />;
  if (!home.data) {
    return (
      <Unread
        title="Could not read the knowledge base"
        why={screens.unread}
        onRetry={() => void home.refetch()}
      />
    );
  }
  if (place.item) {
    return <Article {...screens} home={home.data} section={place.section} item={place.item} />;
  }
  if (place.section) return <Section {...screens} home={home.data} section={place.section} />;
  return <Home {...screens} home={home.data} q={place.q} />;
}

const Loading = () => (
  <div className="flex justify-center py-20">
    <Spinner />
  </div>
);

const Unread = ({ title, why, onRetry }: { title: string; why: string; onRetry: () => void }) => (
  <EmptyState
    icon={BookOpen}
    title={title}
    description={why}
    action={<Button onClick={onRetry}>Try again</Button>}
  />
);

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

function Home({ home, q, href, source, empty }: Screens & { home: KbHome; q: string }) {
  const router = useRouter();
  const [text, setText] = useSearchBox(q, (next) =>
    router.replace(href({ q: next }), { scroll: false }),
  );
  const found = useKbSearch(source, q);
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
      empty={empty(home)}
    />
  );
}

function Section({
  home,
  section,
  href,
  source,
  unread,
}: Screens & { home: KbHome; section: string }) {
  const { data, isPending, refetch } = useKbSection(source, section);
  if (isPending) return <Loading />;
  if (!data) {
    return (
      <Unread title="Could not read this section" why={unread} onRetry={() => void refetch()} />
    );
  }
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
  section: id,
  item,
  href,
  source,
  body,
}: Screens & { home: KbHome; section: string | null; item: Item }) {
  const section = useKbSection(source, id);
  // The menu comes with the item, not after it.
  if (id && section.isPending) return <Loading />;
  return (
    <KbArticleView
      title={nameOf(home)}
      section={section.data ?? null}
      item={item}
      href={href}
      search={<SearchFrom href={href} />}
    >
      {body(item)}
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
