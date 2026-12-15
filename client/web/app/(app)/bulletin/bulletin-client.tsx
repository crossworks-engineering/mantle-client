'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Pin, Presentation } from 'lucide-react';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { BackLink } from '@mantle/web-ui/layout/back-link';
import { formatDayMonthYear } from '@mantle/web-ui/lib/format-datetime';
import { PageOutline } from '@mantle/web-ui/page-outline';
import { Badge } from '@mantle/web-ui/ui/badge';
import { Button } from '@mantle/web-ui/ui/button';
import { Input } from '@mantle/web-ui/ui/input';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useViewerAreas } from '@/components/workspaces/use-shell-workspaces';
import { useEditionFeaturesLoaded } from '@/lib/use-edition-features';
import { mayOpenPath } from '@/lib/workspaces';
import {
  bulletinNotice,
  bulletinOpen,
  type BulletinBoard,
  type BulletinCard,
  type BulletinPage,
} from '@/lib/bulletin';

const BOARD_KEY = ['bulletin', 'board'] as const;

export function BulletinClient() {
  const item = useSearchParams().get('item');
  const on = useEditionFeaturesLoaded();
  // The brain's switch (lib/edition-features.ts): off, the routes answer 404,
  // so the screen says so in place of a failed load. Wait for the shell.
  if (!on) return <Spinner />;
  if (!on.has('bulletin')) {
    return (
      <div className="mx-auto w-full max-w-6xl px-6 py-8 md:py-10">
        <p className="rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          The Bulletin board is not on for this box.
        </p>
      </div>
    );
  }
  return item ? <BulletinReader id={item} /> : <Board />;
}

function Board() {
  const query = useQuery({
    queryKey: BOARD_KEY,
    queryFn: () => apiFetch<BulletinBoard>('/api/bulletin'),
  });
  const canSet = mayOpenPath(useViewerAreas(), '/settings');
  const board = query.data;
  const notice = board ? bulletinNotice(board) : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-8 md:py-10">
      {!board ? (
        <p className="text-sm text-muted-foreground">
          {query.isError ? 'Could not load the bulletin.' : 'Loading...'}
        </p>
      ) : notice ? (
        <p className="rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          {notice}
        </p>
      ) : board.state === 'ok' ? (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {board.cards.map((card) => (
            <li key={card.id}>
              <BulletinCardView card={card} />
            </li>
          ))}
        </ul>
      ) : null}
      {canSet && <FeedForm />}
    </div>
  );
}

function BulletinCardView({ card }: { card: BulletinCard }) {
  const open = bulletinOpen(card);
  const body = (
    <article className="flex h-full flex-col overflow-hidden rounded-lg border bg-card transition-colors hover:border-primary/40">
      {card.cover ? (
        // A picture on the source box: not this app's asset, so no next/image.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={card.cover}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="aspect-[16/9] w-full object-cover"
        />
      ) : (
        <div className="flex aspect-[16/9] w-full items-center justify-center bg-muted/50 text-muted-foreground">
          {card.kind === 'present' ? <Presentation className="size-8" aria-hidden /> : null}
        </div>
      )}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {card.pinned && <Pin className="size-3.5" aria-label="Pinned" />}
          {card.type && <Badge variant="secondary">{card.type}</Badge>}
          {card.date && <span>{formatDayMonthYear(card.date, '')}</span>}
          {!open.inApp && (
            <ExternalLink className="ml-auto size-3.5" aria-label="Opens in a new tab" />
          )}
        </div>
        <h2 className="font-medium leading-snug">{card.title}</h2>
        {card.summary && (
          <p className="line-clamp-3 text-sm text-muted-foreground">{card.summary}</p>
        )}
      </div>
    </article>
  );
  return open.inApp ? (
    <Link href={open.href} className="block h-full">
      {body}
    </Link>
  ) : (
    <a href={open.href} target="_blank" rel="noopener noreferrer" className="block h-full">
      {body}
    </a>
  );
}

function BulletinReader({ id }: { id: string }) {
  const query = useQuery({
    queryKey: ['bulletin', 'item', id],
    queryFn: () =>
      apiFetch<BulletinPage | BulletinCard>(`/api/bulletin/items/${encodeURIComponent(id)}`),
  });
  const item = query.data;
  const page = item && item.kind === 'page' && 'html' in item ? item : null;

  return (
    <div className="flex w-full gap-8 px-6 py-8 md:py-10">
      {page && page.toc.length > 0 && (
        <aside className="hidden w-56 shrink-0 xl:block">
          <div className="sticky top-8 max-h-[calc(100dvh-6rem)] overflow-y-auto scrollbar-thin">
            <PageOutline entries={page.toc} />
          </div>
        </aside>
      )}
      <div className="min-w-0 flex-1">
        <article className={`mx-auto w-full ${page?.width === 'wide' ? 'max-w-5xl' : 'max-w-3xl'}`}>
          <div className="mb-6 flex items-center gap-4">
            <BackLink href="/bulletin">Bulletin</BackLink>
            {item && (
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
              >
                Open the original
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            )}
          </div>
          {!item ? (
            query.isError ? (
              <p className="text-sm text-muted-foreground">
                This item is not on the bulletin, or the source box did not answer.
              </p>
            ) : (
              <Spinner />
            )
          ) : page ? (
            <>
              <h1 className="mb-6 text-2xl font-semibold">{page.title}</h1>
              <div
                // `ProseMirror` scopes the page chrome of share-ui's app.css.
                className="ProseMirror prose dark:prose-invert prose-accent prose-document max-w-none"
                // Cleaned on the brain by an allow list.
                dangerouslySetInnerHTML={{ __html: page.html }}
              />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              This item opens on the source box.{' '}
              <a href={item.url} target="_blank" rel="noopener noreferrer" className="underline">
                Open it in a new tab
              </a>
              .
            </p>
          )}
        </article>
      </div>
    </div>
  );
}

function FeedForm() {
  const client = useQueryClient();
  const current = useQuery({
    queryKey: ['bulletin', 'feed'],
    queryFn: () => apiFetch<{ feed: string | null }>('/api/bulletin/feed'),
  });
  const [draft, setDraft] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (feed: string) =>
      apiFetch<{ feed: string | null }>('/api/bulletin/feed', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ feed }),
      }),
    onSuccess: async () => {
      setDraft(null);
      await client.invalidateQueries({ queryKey: ['bulletin'] });
    },
  });
  const value = draft ?? current.data?.feed ?? '';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(value.trim());
  };

  return (
    <form onSubmit={submit} className="mt-10 max-w-2xl space-y-2 border-t pt-6">
      <label htmlFor="bulletin-feed" className="text-sm font-medium">
        Feed link
      </label>
      <p className="text-xs text-muted-foreground">
        The public share link of the bulletin feed table on the source box. Leave it empty to clear
        it.
      </p>
      <div className="flex gap-2">
        <Input
          id="bulletin-feed"
          value={value}
          placeholder="https://box.example/s/..."
          onChange={(e) => setDraft(e.target.value)}
        />
        <Button type="submit" disabled={save.isPending || current.isLoading}>
          Save
        </Button>
      </div>
      {save.isError && (
        <p className="text-xs text-destructive-ink">{(save.error as Error).message}</p>
      )}
    </form>
  );
}
