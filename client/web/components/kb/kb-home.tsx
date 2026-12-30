'use client';

import Link from 'next/link';
import { ArrowRight, Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { Input } from '@mantle/web-ui/ui/input';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { cn } from '@mantle/web-ui/lib/utils';
import { formatBytes } from '@/lib/upload-progress';
import { countLabel, kindLabel, type KbHome, type KbItem, type KbSectionCard } from '@/lib/kb';
import {
  ItemRow,
  KB_LINK,
  KB_LIST,
  KindIcon,
  ListHeading,
  SECTION_ICONS,
  day,
  itemPlace,
  type KbHref,
} from './kb-parts';

/** A section with one item opens that item. */
const cardHref = (s: KbSectionCard, href: KbHref) =>
  href(s.count === 1 ? itemPlace(s.top[0]!, s.id) : { section: s.id });

/**
 * The front page: the title and the search, the steps of the work in a row,
 * what to read first beside what changed lately, and the other sections. A
 * search takes the place of all of it but the title. Sizes go by the view's
 * own width (container queries), so it reads the same beside an open panel.
 */
export function KbHomeView({
  home,
  href,
  search,
  empty,
}: {
  home: KbHome;
  href: KbHref;
  search: {
    text: string;
    onText: (text: string) => void;
    /** Null: no search asked. */
    hits: readonly KbItem[] | null;
    state: 'ready' | 'busy' | 'failed';
  };
  /** In place of the sections, when there are none. */
  empty: ReactNode;
}) {
  const steps = home.sections.filter((s) => s.step);
  const others = home.sections.filter((s) => !s.step);
  const titles = new Map(home.sections.map((s) => [s.id, s.title]));
  return (
    <div className="space-y-10">
      <header className="space-y-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight break-words @2xl:text-4xl">
            {home.title || home.workspace.name}
          </h1>
          {home.intro && (
            <p className="mt-2 max-w-3xl text-pretty text-muted-foreground">{home.intro}</p>
          )}
        </div>
        {home.sections.length > 0 && (
          <div className="relative max-w-3xl">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              value={search.text}
              onChange={(e) => search.onText(e.target.value)}
              placeholder="Search this knowledge base"
              aria-label="Search this knowledge base"
              className="h-12 pl-10 text-base"
            />
          </div>
        )}
      </header>

      {home.sections.length === 0 ? (
        empty
      ) : search.hits !== null || search.state !== 'ready' ? (
        <Hits {...search} titles={titles} href={href} />
      ) : (
        <>
          {steps.length > 0 && (
            <section aria-label="Follow the work" className="space-y-3">
              <h2 className="text-lg font-semibold">Follow the work</h2>
              <ol className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @4xl:grid-cols-4">
                {steps.map((s, i) => (
                  <StepCard key={s.id} section={s} href={cardHref(s, href)} first={i === 0} />
                ))}
              </ol>
            </section>
          )}
          {(home.start.length > 0 || home.changed.length > 0) && (
            <div className="grid grid-cols-1 gap-x-12 gap-y-10 @3xl:grid-cols-2">
              {home.start.length > 0 && (
                <section aria-label="Start here">
                  <ListHeading>Start here</ListHeading>
                  <ol>
                    {home.start.map((item, i) => (
                      <ItemRow
                        key={item.id}
                        item={{ ...item, summary: null }}
                        href={href(itemPlace(item))}
                        kinds={false}
                        lead={
                          <span className="w-4 shrink-0 font-semibold text-primary-ink tabular-nums">
                            {i + 1}
                          </span>
                        }
                        aside={kindLabel(item, formatBytes)}
                      />
                    ))}
                  </ol>
                </section>
              )}
              {home.changed.length > 0 && (
                <section aria-label="Changed lately">
                  <ListHeading>Changed lately</ListHeading>
                  <ul>
                    {home.changed.map((item) => (
                      <ItemRow
                        key={item.id}
                        item={{ ...item, summary: null }}
                        href={href(itemPlace(item))}
                        kinds={false}
                        aside={day(item)}
                      />
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
          {others.length > 0 && (
            <section aria-label="Look it up" className="space-y-3">
              {steps.length > 0 && <h2 className="text-lg font-semibold">Look it up</h2>}
              <ul className="grid grid-cols-1 gap-3 @2xl:grid-cols-2 @5xl:grid-cols-3">
                {others.map((s) => (
                  <SectionCard key={s.id} section={s} href={href} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/** A step of the work: the whole card opens it, an arrow leads to it from
 *  the one before. */
function StepCard({
  section: s,
  href,
  first,
}: {
  section: KbSectionCard;
  href: string;
  first: boolean;
}) {
  const { icon: Icon } = SECTION_ICONS[s.icon];
  return (
    <li className="relative">
      {!first && (
        <span
          aria-hidden
          className="absolute top-1/2 -left-4.5 z-10 hidden size-6 -translate-y-1/2 items-center justify-center rounded-full bg-card text-primary-ink @4xl:flex"
        >
          <ArrowRight className="size-3.5" />
        </span>
      )}
      <Link
        href={href}
        className="flex h-full flex-col gap-1 rounded-xl bg-accent p-5 text-accent-foreground outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Icon aria-hidden className="mb-2 size-6" />
        <span className="font-semibold break-words">{s.title}</span>
        {s.description && <span className="text-sm text-pretty">{s.description}</span>}
        <span className="mt-auto pt-1 text-xs">{countLabel(s.count, s.kinds)}</span>
      </Link>
    </li>
  );
}

function SectionCard({ section: s, href }: { section: KbSectionCard; href: KbHref }) {
  const { icon: Icon } = SECTION_ICONS[s.icon];
  return (
    <li className="flex flex-col gap-2 rounded-xl border bg-card p-5 text-card-foreground">
      <div className="flex items-baseline gap-2.5">
        <Icon aria-hidden className="size-4.5 shrink-0 translate-y-0.5 text-primary-ink" />
        <Link
          href={cardHref(s, href)}
          className={cn(KB_LINK, 'min-w-0 flex-1 font-semibold break-words')}
        >
          {s.title}
        </Link>
        <span className="shrink-0 text-xs text-muted-foreground">
          {countLabel(s.count, s.kinds)}
        </span>
      </div>
      {s.description && (
        <p className="text-sm text-pretty text-muted-foreground">{s.description}</p>
      )}
      <ul className="mt-1 space-y-1.5 text-sm">
        {s.top.map((item) => (
          <li key={item.id} className="flex items-center gap-2">
            {s.kinds.length > 1 && <KindIcon kind={item.kind} className="size-3.5" />}
            <Link href={href(itemPlace(item, s.id))} className={cn(KB_LINK, 'truncate')}>
              {item.title}
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}

function Hits({
  hits,
  state,
  titles,
  href,
}: {
  hits: readonly KbItem[] | null;
  state: 'ready' | 'busy' | 'failed';
  titles: ReadonlyMap<string, string>;
  href: KbHref;
}) {
  if (state === 'failed') {
    return <p className="text-muted-foreground">The search did not work. Try again in a moment.</p>;
  }
  if (!hits) {
    return (
      <div className="flex max-w-3xl justify-center py-10">
        <Spinner />
      </div>
    );
  }
  if (hits.length === 0) {
    return (
      <p className="text-muted-foreground" role="status">
        Nothing here has these words. Try other words, or open a section.
      </p>
    );
  }
  return (
    <section
      aria-label="Search results"
      aria-busy={state === 'busy'}
      className={cn(KB_LIST, state === 'busy' && 'opacity-60')}
    >
      <ListHeading>{countLabel(hits.length, [...new Set(hits.map((h) => h.kind))])}</ListHeading>
      <ul>
        {hits.map((h) => (
          <ItemRow
            key={h.id}
            item={h}
            href={href(itemPlace(h))}
            kinds
            aside={h.section ? titles.get(h.section) : undefined}
          />
        ))}
      </ul>
    </section>
  );
}
