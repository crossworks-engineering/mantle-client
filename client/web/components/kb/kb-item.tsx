'use client';

import dynamic from 'next/dynamic';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Expand, FolderTree, Pencil, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { JSONContent } from '@tiptap/react';
import type { PageRow } from '@mantle/client-types';
import { buildPageToc } from '@mantle/content-core/page-toc';
import { CanvasSandbox } from '@mantle/share-ui/canvas-sandbox';
import { revealInFolds } from '@mantle/share-ui/heading-fold-dom';
import { apiFetch, apiUrl, withAuth } from '@mantle/web-ui/api-fetch';
import { useAssetUrl } from '@mantle/web-ui/hooks/use-asset-url';
import { formatDayMonthYear } from '@mantle/web-ui/lib/format-datetime';
import { scrollBehavior } from '@mantle/web-ui/lib/motion';
import { PageOutline } from '@mantle/web-ui/page-outline';
import { Button } from '@mantle/web-ui/ui/button';
import { Skeleton } from '@mantle/web-ui/ui/skeleton';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useToast } from '@mantle/web-ui/ui/toast';
import { FilePreviewBody, ownFileBytes } from '@/app/(app)/files/file-preview-body';
import type { FileRow } from '@/app/(app)/files/files-shared';
import type { PresentDetail } from '@/app/(app)/present/present-view';
import { NoteMarkdown } from '@/components/note-markdown';
import { itemAccess } from '@/lib/item-access';
import { ownerNoteAssetPath } from '@/lib/note-media';
import { formatBytes } from '@/lib/upload-progress';
import { kindLabel, type KbKind } from '@/lib/kb';
import type { KbHref } from './kb-parts';

// The reader carries the page engine (about a megabyte): it loads with the
// first page, not with the front page.
const PageView = dynamic(
  () => import('@/components/page-editor/page-view').then((m) => m.PageView),
  { ssr: false, loading: () => <BodyLoading /> },
);

const BodyLoading = () => (
  <div className="space-y-3 py-2">
    <Skeleton className="h-4 w-2/3" />
    <Skeleton className="h-4 w-full" />
    <Skeleton className="h-4 w-5/6" />
  </div>
);

/** An item of this box, as a reader reads it: a page's published text, never
 *  its draft. */
export function KbItemBody({ item, href }: { item: { kind: KbKind; id: string }; href: KbHref }) {
  if (item.kind === 'file') return <FileBody key={item.id} id={item.id} />;
  if (item.kind === 'present') return <PresentBody key={item.id} id={item.id} />;
  return <PageBody key={item.id} id={item.id} href={href} />;
}

function ItemTitle({
  title,
  about,
  actions,
}: {
  title: string;
  about: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0 flex-1 basis-72">
        <h1 className="text-3xl font-bold tracking-tight break-words">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{about}</p>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

const updated = (at: string) => `Updated ${formatDayMonthYear(at)}`;

/** The title is not known when an item does not load. */
const Unread = () => (
  <p className="py-10 text-muted-foreground" role="status">
    This item could not be loaded. It may have been moved, or you may not have access to it.
  </p>
);

/** The page's own row and texts (GET /api/pages/:id). Under the Pages
 *  screen's key, so an edit there shows here. */
type PageDetail = PageRow & { doc: JSONContent | null; folderId: string | null };

const PAGE_PATH = /^\/pages\/([0-9a-f-]{36})\/?$/i;

function PageBody({ id, href }: { id: string; href: KbHref }) {
  const router = useRouter();
  const bodyRef = useRef<HTMLDivElement>(null);
  const { data: page, isPending } = useQuery({
    queryKey: ['pages', id],
    queryFn: () => apiFetch<{ page: PageDetail }>(`/api/pages/${id}`).then((r) => r.page),
  });
  const doc = page?.doc ?? null;
  const toc = useMemo(() => (doc ? buildPageToc(doc) : []), [doc]);
  // The page's blocks carry `data-block-id` here, no `id`: the outline's own
  // jump does not find them.
  const jump = useCallback((block: string) => {
    const el = bodyRef.current?.querySelector(`[data-block-id="${CSS.escape(block)}"]`);
    revealInFolds(el);
    el?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  }, []);
  /** A link to another page is read here too, not in the folders. */
  const stay = (e: React.MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const link = (e.target as Element).closest?.('a[href]');
    if (!(link instanceof HTMLAnchorElement) || link.origin !== window.location.origin) return;
    const to = PAGE_PATH.exec(link.pathname)?.[1];
    if (!to) return;
    e.preventDefault();
    router.push(href({ item: { kind: 'page', id: to } }));
  };

  if (isPending) return <BodyLoading />;
  if (!page) return <Unread />;
  const written = !!doc?.content?.some((n) => n.type !== 'paragraph' || n.content?.length);
  return (
    <>
      <ItemTitle
        title={page.title}
        about={updated(page.updatedAt)}
        actions={
          itemAccess(page).edit && (
            <Button asChild variant="outline">
              <Link href={`/pages/${id}?edit=1`}>
                <Pencil aria-hidden />
                Edit page
              </Link>
            </Button>
          )
        }
      />
      <div className="flex gap-10">
        <div ref={bodyRef} className="max-w-[52rem] min-w-0 flex-1" onClickCapture={stay}>
          {written ? (
            <PageView content={doc!} folderId={page.folderId} />
          ) : (
            <p className="text-muted-foreground">Nothing is published on this page yet.</p>
          )}
        </div>
        {toc.length > 1 && (
          <aside className="sticky top-8 hidden max-h-[calc(100dvh-9rem)] w-52 shrink-0 self-start overflow-y-auto scrollbar-thin @6xl:block">
            <PageOutline entries={toc} onJump={jump} />
          </aside>
        )}
      </div>
    </>
  );
}

function FileBody({ id }: { id: string }) {
  const toAsset = useAssetUrl();
  const { data, isPending } = useQuery({
    queryKey: ['files', 'kb', id],
    queryFn: () => apiFetch<{ file: FileRow; content?: string }>(`/api/files/files/${id}`),
  });
  if (isPending) return <BodyLoading />;
  if (!data) return <Unread />;
  const { file, content = '' } = data;
  return (
    <>
      <ItemTitle
        title={file.filename}
        about={`${kindLabel({ kind: 'file', mime: file.mimeType, size: file.sizeBytes }, formatBytes)}. ${updated(file.updatedAt)}`}
        actions={
          <>
            <Button asChild variant="outline">
              <a href={toAsset(ownFileBytes(id, 'raw'))} download={file.filename}>
                <Download aria-hidden />
                Download
              </a>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/files?file=${id}`}>
                <FolderTree aria-hidden />
                Show in Files
              </Link>
            </Button>
          </>
        }
      />
      {!file.isText ? (
        // The preview fills its frame: a picture zooms in it, a PDF scrolls.
        <div className="flex h-[75dvh] min-h-80 flex-col overflow-hidden rounded-xl border">
          <FilePreviewBody file={file} bytesPath={ownFileBytes} />
        </div>
      ) : /\.(md|markdown)$/i.test(file.filename) ? (
        <div className="prose prose-sm max-w-[52rem] dark:prose-invert prose-accent prose-document">
          <NoteMarkdown content={content} assetPath={ownerNoteAssetPath} />
        </div>
      ) : (
        <pre className="max-h-[75dvh] overflow-auto rounded-xl border p-5 font-mono text-sm whitespace-pre-wrap scrollbar-thin">
          {content}
        </pre>
      )}
    </>
  );
}

function PresentBody({ id }: { id: string }) {
  const toast = useToast();
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [run, setRun] = useState(0);
  // Full screen needs the running frame.
  const [up, setUp] = useState(false);
  const { data: present, isPending } = useQuery({
    queryKey: ['presents', id],
    queryFn: () =>
      apiFetch<{ present: PresentDetail }>(`/api/presents/${id}`).then((r) => r.present),
  });
  if (isPending) return <BodyLoading />;
  if (!present) return <Unread />;
  const about = present.description ?? present.summary;
  return (
    <>
      <ItemTitle
        title={present.title}
        about={`Present. ${updated(present.updatedAt)}`}
        actions={
          <>
            <Button
              disabled={!up}
              onClick={() =>
                frame.current
                  ?.requestFullscreen()
                  .then(() => frame.current?.focus())
                  .catch(() => toast.error('Full screen is not available here'))
              }
            >
              <Expand aria-hidden />
              Full screen
            </Button>
            <Button variant="outline" onClick={() => setRun((n) => n + 1)}>
              <RotateCcw aria-hidden />
              Start again
            </Button>
          </>
        }
      />
      {about && <p className="mb-5 max-w-3xl text-pretty">{about}</p>}
      <div className="relative h-[70dvh] min-h-80 overflow-hidden rounded-xl border">
        <CanvasSandbox
          reloadKey={`${present.rev}:${run}`}
          presentId={id}
          apiBase={apiUrl(`/api/presents/${id}`)}
          fetcher={(input, init) => fetch(input, withAuth(init))}
          title={present.title}
          frameRef={frame}
          loader={<Spinner />}
          onReady={() => setUp(true)}
          onDown={() => setUp(false)}
        />
      </div>
    </>
  );
}
