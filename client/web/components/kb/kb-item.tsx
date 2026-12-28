'use client';

import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Expand, FolderTree, Pencil, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import type { JSONContent } from '@tiptap/react';
import type { PageRow } from '@mantle/client-types';
import { CanvasSandbox } from '@mantle/share-ui/canvas-sandbox';
import { apiFetch, apiUrl, withAuth } from '@mantle/web-ui/api-fetch';
import { useAssetUrl } from '@mantle/web-ui/hooks/use-asset-url';
import { Button } from '@mantle/web-ui/ui/button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useToast } from '@mantle/web-ui/ui/toast';
import { ownFileBytes } from '@/app/(app)/files/file-preview-body';
import type { FileRow } from '@/app/(app)/files/files-shared';
import type { PresentDetail } from '@/app/(app)/present/present-view';
import { itemAccess } from '@/lib/item-access';
import { ownerNoteAssetPath } from '@/lib/note-media';
import type { KbKind } from '@/lib/kb';
import { BodyLoading, FileArticle, ItemTitle, PageArticle, updated } from './kb-item-parts';
import type { KbHref } from './kb-parts';

/** An item of this box, as a reader reads it: a page's published text, never
 *  its draft. */
export function KbItemBody({ item, href }: { item: { kind: KbKind; id: string }; href: KbHref }) {
  if (item.kind === 'file') return <FileBody key={item.id} id={item.id} />;
  if (item.kind === 'present') return <PresentBody key={item.id} id={item.id} />;
  return <PageBody key={item.id} id={item.id} href={href} />;
}

/** The title is not known when an item does not load. */
const Unread = () => (
  <p className="py-10 text-muted-foreground" role="status">
    This item could not be loaded. It may have been moved, or you may not have access to it.
  </p>
);

/** The page's own row and texts (GET /api/pages/:id). Under the Pages
 *  screen's key, so an edit there shows here. */
type PageDetail = PageRow & { doc: JSONContent | null; folderId: string | null };

function PageBody({ id, href }: { id: string; href: KbHref }) {
  const { data: page, isPending } = useQuery({
    queryKey: ['pages', id],
    queryFn: () => apiFetch<{ page: PageDetail }>(`/api/pages/${id}`).then((r) => r.page),
  });
  if (isPending) return <BodyLoading />;
  if (!page) return <Unread />;
  return (
    <PageArticle
      title={page.title}
      updatedAt={page.updatedAt}
      doc={page.doc}
      href={href}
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
      view={{ folderId: page.folderId }}
    />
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
  return (
    <FileArticle
      file={data.file}
      content={data.content ?? ''}
      download={toAsset(ownFileBytes(id, 'raw'))}
      bytesPath={ownFileBytes}
      markdown={{ assetPath: ownerNoteAssetPath }}
      actions={
        <Button asChild variant="outline">
          <Link href={`/files?file=${id}`}>
            <FolderTree aria-hidden />
            Show in Files
          </Link>
        </Button>
      }
    />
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
