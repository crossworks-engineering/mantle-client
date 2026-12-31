'use client';

import dynamic from 'next/dynamic';
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type Ref,
} from 'react';
import { Download, Expand, RotateCcw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { JSONContent } from '@tiptap/react';
import { buildPageToc } from '@mantle/content-core/page-toc';
import { revealInFolds } from '@mantle/share-ui/heading-fold-dom';
import { formatDayMonthYear } from '@mantle/web-ui/lib/format-datetime';
import { cn } from '@mantle/web-ui/lib/utils';
import { scrollBehavior } from '@mantle/web-ui/lib/motion';
import { PageOutline } from '@mantle/web-ui/page-outline';
import { Button } from '@mantle/web-ui/ui/button';
import { Skeleton } from '@mantle/web-ui/ui/skeleton';
import { useToast } from '@mantle/web-ui/ui/toast';
import { FilePreviewBody } from '@/app/(app)/files/file-preview-body';
import type { FileRow } from '@/app/(app)/files/files-shared';
import { NoteMarkdown } from '@/components/note-markdown';
import type { PageView as PageViewType } from '@/components/page-editor/page-view';
import { formatBytes } from '@/lib/upload-progress';
import { kbItemAt, kindLabel } from '@/lib/kb';
import { KB_TEXT, type KbHref } from './kb-parts';
import { useCanvasHeight } from './use-canvas-height';

/**
 * How a knowledge base draws an item, of this box (kb-item.tsx) or of the
 * box that shares it (shared-kb.tsx). Each reads the item its own way.
 */

// The reader carries the page engine (about a megabyte): it loads with the
// first page, not with the front page.
const PageView = dynamic(
  () => import('@/components/page-editor/page-view').then((m) => m.PageView),
  { ssr: false, loading: () => <BodyLoading /> },
);

export const BodyLoading = () => (
  <div className="space-y-3 py-2">
    <Skeleton className="h-4 w-2/3" />
    <Skeleton className="h-4 w-full" />
    <Skeleton className="h-4 w-5/6" />
  </div>
);

export function ItemTitle({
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

/** A page's published text, with its outline. A link to another item the view
 *  can show is read here too, not in its own screen. */
export function PageArticle({
  title,
  updatedAt,
  doc,
  href,
  actions,
  pathOf = (link) => (link.origin === window.location.origin ? link.pathname + link.search : null),
  view,
}: {
  title: string;
  updatedAt: string;
  doc: JSONContent | null;
  href: KbHref;
  actions?: ReactNode;
  /** A link's address on the item's own box; null: it leads elsewhere. */
  pathOf?: (link: HTMLAnchorElement) => string | null;
  view: Omit<ComponentProps<typeof PageViewType>, 'content'>;
}) {
  const router = useRouter();
  const bodyRef = useRef<HTMLDivElement>(null);
  const toc = useMemo(() => (doc ? buildPageToc(doc) : []), [doc]);
  // The page's blocks carry `data-block-id` here, no `id`: the outline's own
  // jump does not find them.
  const jump = useCallback((block: string) => {
    const el = bodyRef.current?.querySelector(`[data-block-id="${CSS.escape(block)}"]`);
    revealInFolds(el);
    el?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  }, []);
  const stay = (e: React.MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const link = (e.target as Element).closest?.('a[href]');
    const item = link instanceof HTMLAnchorElement && kbItemAt(pathOf(link) ?? '');
    if (!item) return;
    e.preventDefault();
    router.push(href({ item }));
  };
  const written = !!doc?.content?.some((n) => n.type !== 'paragraph' || n.content?.length);
  return (
    <>
      <ItemTitle title={title} about={updated(updatedAt)} actions={actions} />
      <div className="flex gap-10">
        <div ref={bodyRef} className={cn(KB_TEXT, 'min-w-0 flex-1')} onClickCapture={stay}>
          {written ? (
            <PageView content={doc!} {...view} />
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

/** A file: its preview, or its text. */
export function FileArticle({
  file,
  content,
  download,
  actions,
  bytesPath,
  markdown,
}: {
  file: FileRow;
  /** A text file's; a node in its place while it is read. */
  content: string | { waiting: ReactNode };
  /** The address its bytes come from. */
  download: string;
  actions?: ReactNode;
  bytesPath: ComponentProps<typeof FilePreviewBody>['bytesPath'];
  markdown: Omit<ComponentProps<typeof NoteMarkdown>, 'content'>;
}) {
  return (
    <>
      <ItemTitle
        title={file.filename}
        about={`${kindLabel({ kind: 'file', mime: file.mimeType, size: file.sizeBytes }, formatBytes)}. ${updated(file.updatedAt)}`}
        actions={
          <>
            <Button asChild variant="outline">
              <a href={download} download={file.filename}>
                <Download aria-hidden />
                Download
              </a>
            </Button>
            {actions}
          </>
        }
      />
      {!file.isText ? (
        // The preview fills its frame: a picture zooms in it, a PDF scrolls.
        <div className="flex h-[75dvh] min-h-80 flex-col overflow-hidden rounded-xl border">
          <FilePreviewBody file={file} bytesPath={bytesPath} />
        </div>
      ) : typeof content !== 'string' ? (
        content.waiting
      ) : /\.(md|markdown)$/i.test(file.filename) ? (
        <div
          className={cn(KB_TEXT, 'prose prose-sm dark:prose-invert prose-accent prose-document')}
        >
          <NoteMarkdown content={content} {...markdown} />
        </div>
      ) : (
        <pre className="max-h-[75dvh] overflow-auto rounded-xl border p-5 font-mono text-sm whitespace-pre-wrap scrollbar-thin">
          {content}
        </pre>
      )}
    </>
  );
}

/** How a present runs here: what the canvas in it takes. */
type PresentRun = {
  title: string;
  /** A new value starts it again. */
  reloadKey: string;
  frameRef: Ref<HTMLIFrameElement>;
  onReady: () => void;
  onDown: () => void;
};

/** A present, running, as tall as it is: the page scrolls, not the present. */
export function PresentArticle({
  title,
  description,
  summary,
  updatedAt,
  rev,
  canvas,
}: {
  title: string;
  description: string | null;
  summary: string | null;
  updatedAt: string;
  rev: number;
  canvas: (run: PresentRun) => ReactNode;
}) {
  const toast = useToast();
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [run, setRun] = useState(0);
  // Full screen needs the running frame.
  const [up, setUp] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const tall = useCanvasHeight(frame, box, up);
  const about = description ?? summary;
  return (
    <>
      <ItemTitle
        title={title}
        about={`Present. ${updated(updatedAt)}`}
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
              Replay from the start
            </Button>
          </>
        }
      />
      {about && <p className="mb-5 max-w-3xl text-pretty">{about}</p>}
      <div
        ref={box}
        className="relative box-content h-[70dvh] min-h-80 overflow-hidden rounded-xl border"
        style={tall ? { height: `max(70dvh, ${tall}px)` } : undefined}
      >
        {canvas({
          title,
          reloadKey: `${rev}:${run}`,
          frameRef: frame,
          onReady: () => setUp(true),
          onDown: () => setUp(false),
        })}
      </div>
    </>
  );
}
