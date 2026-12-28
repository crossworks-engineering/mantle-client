'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@mantle/web-ui/lib/utils';
import { groupName, neighbours, type KbItem, type KbSection } from '@/lib/kb';
import { KB_LINK, KindIcon, itemPlace, type KbHref } from './kb-parts';

/**
 * One item, read in its section: the folder's other items at the left, the
 * item, and the items before and after it. The item itself (`children`) is
 * drawn by kind (kb-item.tsx); an item in no section has no menu.
 */
export function KbArticleView({
  title,
  section: data,
  item,
  href,
  search,
  children,
}: {
  /** The knowledge base's. */
  title: string;
  section: KbSection | null;
  item: { id: string };
  href: KbHref;
  search: ReactNode;
  children: ReactNode;
}) {
  const groups = data?.groups ?? [];
  const here = groups.find((g) => g.items.some((i) => i.id === item.id));
  const { previous, next } = neighbours(groups, item.id);
  const kinds = new Set(groups.flatMap((g) => g.items.map((i) => i.kind))).size > 1;
  const section = here ? data!.section : null;

  return (
    <div
      className={cn('grid grid-cols-1 gap-x-10', section && '@4xl:grid-cols-[14rem_minmax(0,1fr)]')}
    >
      {section && here && (
        <nav
          aria-label={section.title}
          className="sticky top-8 hidden max-h-[calc(100dvh-9rem)] self-start overflow-y-auto pb-4 text-sm scrollbar-thin @4xl:block"
        >
          <Link
            href={href({ section: section.id })}
            className={cn(KB_LINK, 'mb-3 flex items-center gap-2 font-semibold text-primary-ink')}
          >
            <ArrowLeft aria-hidden className="size-3.5 shrink-0" />
            {section.title}
          </Link>
          {here.name && <MenuLabel>{here.name}</MenuLabel>}
          <ul>
            {here.items.map((i) => (
              <li key={i.id}>
                <Link
                  href={href(itemPlace(i, section.id))}
                  aria-current={i.id === item.id ? 'page' : undefined}
                  className={cn(
                    'flex items-start gap-2 rounded-md px-3 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                    i.id === item.id
                      ? 'bg-accent font-semibold text-accent-foreground'
                      : 'hover:bg-foreground/[0.06]',
                  )}
                >
                  {kinds && (
                    <KindIcon kind={i.kind} className="mt-0.5 size-3.5 text-current opacity-70" />
                  )}
                  <span className="min-w-0 break-words">{i.title}</span>
                </Link>
              </li>
            ))}
          </ul>
          {groups.length > 1 && (
            <>
              <MenuLabel className="mt-5">More in {section.title}</MenuLabel>
              <ul>
                {groups
                  .filter((g) => g !== here)
                  .map((g) => (
                    <li key={groupName(g)}>
                      <Link
                        href={href(itemPlace(g.items[0]!, section.id))}
                        className="block rounded-md px-3 py-1.5 outline-none hover:bg-foreground/[0.06] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      >
                        {groupName(g)}
                      </Link>
                    </li>
                  ))}
              </ul>
            </>
          )}
        </nav>
      )}
      <article className="min-w-0">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <Crumbs
            trail={[
              { label: title, href: href() },
              ...(section ? [{ label: section.title, href: href({ section: section.id }) }] : []),
              ...(section && here?.name ? [{ label: here.name }] : []),
            ]}
          />
          {search}
        </div>
        {children}
        {section && (previous || next) && (
          <nav
            aria-label="Previous and next"
            className="mt-10 grid grid-cols-1 gap-3 border-t pt-8 @xl:grid-cols-2"
          >
            <Neighbour item={previous} label="Previous" section={section.id} href={href} />
            <Neighbour item={next} label="Next" section={section.id} href={href} end />
          </nav>
        )}
      </article>
    </div>
  );
}

const MenuLabel = ({ children, className }: { children: ReactNode; className?: string }) => (
  <p className={cn('mb-1 px-3 text-xs text-muted-foreground', className)}>{children}</p>
);

/** The way back to the front page. */
export function Crumbs({ trail }: { trail: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
      <ol className="flex flex-wrap gap-x-1.5">
        {trail.map((c, i) => (
          <li key={i} className="flex gap-x-1.5 break-words">
            {i > 0 && <span aria-hidden>/</span>}
            {c.href ? (
              <Link href={c.href} className={cn(KB_LINK, 'underline')}>
                {c.label}
              </Link>
            ) : (
              c.label
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Neighbour({
  item,
  label,
  section,
  href,
  end = false,
}: {
  item: KbItem | null;
  label: string;
  section: string;
  href: KbHref;
  end?: boolean;
}) {
  if (!item) return <span aria-hidden className="hidden @xl:block" />;
  return (
    <Link
      href={href(itemPlace(item, section))}
      className={cn(
        'flex flex-col gap-1 rounded-xl border px-4 py-3 outline-none hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring',
        end && 'text-end',
      )}
    >
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="font-semibold break-words">{item.title}</span>
    </Link>
  );
}
