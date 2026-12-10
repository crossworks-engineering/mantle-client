'use client';

/**
 * A PDF's DocLang file (`.dclg`), seen by a person (mantle
 * docs/pipelines.md, "The DocLang viewer"): read only, page by page, in
 * reading order. Headings, text, list items, form fields, tags and the
 * title block as they are; each table in the Tables grid the Data view
 * uses (file-data.tsx), its caption above it; a table that runs on over
 * pages as one table on its first page. Page furniture (running heads,
 * page numbers) is dimmed. Pictures, charts and sketches are never drawn:
 * a picture shows its caption, and a link only when the file names a web
 * address.
 *
 * The brain reads the file with its one DocLang parser and sends the
 * blocks (GET /api/files/files/:id/doclang?read=1), in the login's own
 * scope: a member sees the `.dclg` only when they could open it by hand.
 * The page is in the URL (`view=doclang&dlpage=`), so a link opens it. The
 * pure parts are in file-doclang-model.ts.
 */
import { Fragment, useMemo, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  ExternalLink,
  ImageOff,
  Loader2,
  ScrollText,
} from 'lucide-react';
import { ApiError, apiFetch } from '@mantle/web-ui/api-fetch';
import { useAssetUrl } from '@mantle/web-ui/hooks/use-asset-url';
import { Button } from '@mantle/web-ui/ui/button';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { KIND_TINT, describeFile } from '@mantle/web-ui/lib/mime-label';
import { cn } from '@mantle/web-ui/lib/utils';
import { fmtSize } from './files-shared';
import {
  RAW_KINDS,
  SMALL_KINDS,
  fieldGroups,
  pageIndex,
  readDoclangView,
  tableDoc,
  tableHeight,
  tablePages,
  withDoclangView,
  type DoclangAnswer,
  type DoclangBlock,
} from './file-doclang-model';

/** The Tables grid, loaded only when the view opens (as in file-data.tsx). */
const TableGrid = dynamic(
  () => import('@/components/table-grid/table-grid').then((m) => m.TableGrid),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />
      </div>
    ),
  },
);

/** The grid never edits here: the viewer is read only. */
const noChange = () => {};

/** Whether a PDF has a `.dclg` the login reads: the DocLang button shows
 *  only then. One small read (no pages), for a PDF only. */
export function useDoclangOf(fileId: string, isPdf: boolean) {
  return useQuery({
    queryKey: ['files', 'doclang', fileId],
    queryFn: () => apiFetch<DoclangAnswer>(`/api/files/files/${fileId}/doclang`),
    enabled: isPdf,
    staleTime: 30_000,
  });
}

/** A finished empty, loading or error state in the middle of the area. */
function Notice({
  icon,
  title,
  body,
  error = false,
}: {
  icon: ReactNode;
  title: string;
  body?: string;
  error?: boolean;
}) {
  return (
    <div
      role={error ? 'alert' : undefined}
      className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-8 text-center"
    >
      {icon}
      <p className={cn('max-w-md text-sm font-medium', error && 'text-destructive-ink')}>{title}</p>
      {body && <p className="max-w-md text-xs text-muted-foreground">{body}</p>}
    </div>
  );
}

/** The PDF it was made from (a click opens it), the DocLang version and
 *  pages, whether it is current, and a download. One thin row. */
function SourceBar({
  filename,
  onOpenFile,
  answer,
}: {
  filename: string;
  onOpenFile: () => void;
  answer: Extract<DoclangAnswer, { kind: 'doclang' }> | null;
}) {
  const toAsset = useAssetUrl();
  const d = describeFile('', filename);
  const Icon = d.icon;
  const view = answer?.view;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-border px-3 py-1 text-xs">
      <span className="shrink-0 text-muted-foreground">DocLang of</span>
      <RowButton
        onClick={onOpenFile}
        title="Open the file"
        className="flex min-w-0 items-center gap-1.5 rounded px-1 hover:bg-muted/40"
      >
        <Icon aria-hidden className={`size-3.5 shrink-0 ${KIND_TINT[d.kind]}`} />
        <span className="truncate font-medium underline-offset-2 hover:underline">{filename}</span>
      </RowButton>
      {answer && !answer.current && (
        <span
          className="shrink-0 text-warning-ink"
          title="The next read of the PDF writes it again"
        >
          · made from an older version of the PDF
        </span>
      )}
      <span className="ml-auto flex shrink-0 items-center gap-2 text-muted-foreground">
        {view && (
          <span>
            {view.version ? `DocLang ${view.version}, ` : ''}
            {view.pages.length} page{view.pages.length === 1 ? '' : 's'}, read only.
          </span>
        )}
        {answer && (
          <Button size="2xs" variant="ghost" asChild>
            <a
              href={toAsset(`/api/files/files/${answer.file.id}?raw=1`)}
              download={answer.file.filename}
              title={`Download ${answer.file.filename} (${fmtSize(answer.file.sizeBytes)})`}
            >
              <Download />
              Download .dclg
            </a>
          </Button>
        )}
      </span>
    </div>
  );
}

/** A PDF's DocLang file, a page at a time. It fills the content area
 *  beside the folder tree, as the Data view does. */
export function FileDoclangView({
  fileId,
  filename,
  onOpenFile,
}: {
  fileId: string;
  filename: string;
  onOpenFile: () => void;
}) {
  const got = useQuery({
    queryKey: ['files', 'doclang', fileId, 'read'],
    queryFn: () => apiFetch<DoclangAnswer>(`/api/files/files/${fileId}/doclang?read=1`),
    // A new read of the PDF writes it again: read it each time the view opens.
    gcTime: 0,
  });
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const url = readDoclangView(params);
  const goTo = (page: number) =>
    router.replace(`${pathname}?${withDoclangView(params, { on: true, page })}`, {
      scroll: false,
    });

  const answer = got.data?.kind === 'doclang' ? got.data : null;
  const pages = answer?.view?.pages ?? [];
  const at = pageIndex(pages, url.on ? url.page : 1);
  const page = pages[at];

  let body: ReactNode;
  if (got.isPending) {
    body = (
      <Notice
        icon={<Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />}
        title="Reading the DocLang file…"
      />
    );
  } else if (got.isError) {
    body = (
      <Notice
        error
        icon={<AlertTriangle className="size-5 text-destructive-ink" aria-hidden />}
        title="Could not read the DocLang file."
        body={got.error instanceof ApiError ? got.error.message : undefined}
      />
    );
  } else if (!answer || !page) {
    body = (
      <Notice
        icon={<ScrollText className="size-6 text-muted-foreground" aria-hidden />}
        title={answer ? 'The DocLang file has no pages.' : 'This file has no DocLang file.'}
        body={answer ? undefined : 'A mixed PDF gets one when it is read.'}
      />
    );
  } else {
    body = (
      <>
        <div
          key={page.page}
          className="min-h-0 flex-1 overflow-auto scrollbar-thin"
          tabIndex={0}
          role="region"
          aria-label={`Page ${page.page}`}
        >
          <article className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-4 text-sm">
            {page.blocks.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">Nothing on this page.</p>
            ) : (
              page.blocks.map((b, i) => <Block key={i} block={b} onPage={goTo} />)
            )}
          </article>
        </div>
        <PagePager
          at={at}
          pages={pages.map((p) => p.page)}
          left={answer.view?.pagesLeft ?? 0}
          onPage={goTo}
        />
      </>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <SourceBar filename={filename} onOpenFile={onOpenFile} answer={answer} />
      {body}
    </div>
  );
}

/** One block of a page. */
function Block({ block: b, onPage }: { block: DoclangBlock; onPage: (page: number) => void }) {
  const dim = 'furniture' in b && b.furniture;
  const furniture = dim ? 'text-xs text-muted-foreground/70' : '';
  switch (b.el) {
    case 'heading': {
      const size =
        b.level <= 1 ? 'text-lg' : b.level === 2 ? 'text-base' : 'text-sm text-foreground/90';
      return (
        <p
          role="heading"
          aria-level={Math.min(Math.max(b.level + 1, 2), 6)}
          className={cn('mt-2 font-semibold', size, furniture)}
        >
          {b.text}
        </p>
      );
    }
    case 'text':
      if (RAW_KINDS.has(b.kind)) {
        return (
          <pre className="overflow-x-auto scrollbar-thin rounded-md border border-border bg-muted/30 p-2 font-mono text-xs whitespace-pre-wrap">
            {b.text}
          </pre>
        );
      }
      return (
        <p
          className={cn(
            'leading-relaxed whitespace-pre-wrap',
            SMALL_KINDS.has(b.kind) && 'text-xs text-muted-foreground',
            furniture,
          )}
          title={dim ? 'Page header or footer' : undefined}
        >
          {b.text}
        </p>
      );
    case 'item':
      return (
        <p
          className={cn('leading-relaxed', furniture)}
          style={{ paddingLeft: `${Math.min(b.level, 6) * 1.25}rem` }}
        >
          {b.text}
        </p>
      );
    case 'table':
      return <TableBlock block={b} />;
    case 'table-on':
      return (
        <p className="rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
          {b.caption ? `“${b.caption}”` : 'A table'} goes on here. It is shown whole on{' '}
          <RowButton
            onClick={() => onPage(b.from)}
            className="inline rounded px-0.5 font-medium text-foreground underline underline-offset-2"
          >
            page {b.from}
          </RowButton>
          .
        </p>
      );
    case 'picture':
      return (
        <figure className="flex items-start gap-3 rounded-md border border-dashed border-border bg-muted/20 px-3 py-2 text-xs">
          <ImageOff className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-muted-foreground">
              {b.kind === 'chart' ? 'A chart' : 'A picture'}, not drawn here.
            </span>
            {b.caption && <figcaption className="font-medium">{b.caption}</figcaption>}
            {b.text && <span className="text-muted-foreground">{b.text}</span>}
            {b.src && (
              <a
                href={b.src}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline underline-offset-2"
              >
                <ExternalLink className="size-3" aria-hidden />
                Open the image
              </a>
            )}
          </div>
        </figure>
      );
    case 'fields':
      return (
        <section aria-label="Form fields" className="rounded-md border border-border">
          <p className="border-b border-border bg-muted/30 px-3 py-1 text-xs font-medium">
            Form fields
          </p>
          {fieldGroups(b.fields).map((g, i) => (
            <Fragment key={i}>
              {g.section && (
                <p className="px-3 pt-2 text-xs font-medium text-muted-foreground">{g.section}</p>
              )}
              <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-1 px-3 py-2">
                {g.fields.map((f, k) => (
                  <Fragment key={k}>
                    <dt className="text-muted-foreground">{f.label || '(no label)'}</dt>
                    <dd className="min-w-0 break-words">
                      {f.value || <span className="text-muted-foreground">(empty)</span>}
                      {f.kind && (
                        <span className="ml-2 text-[11px] text-muted-foreground">{f.kind}</span>
                      )}
                    </dd>
                  </Fragment>
                ))}
              </dl>
            </Fragment>
          ))}
        </section>
      );
    case 'tags':
      return (
        <section aria-label="Tags" className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Tags</span>
          {b.tags.map((t, i) => (
            <span
              key={i}
              className="rounded-full border border-border bg-muted/30 px-2 py-0.5 font-mono text-xs"
              title={[t.type, t.region].filter(Boolean).join(', ') || undefined}
            >
              {t.value}
            </span>
          ))}
        </section>
      );
    case 'title':
      return (
        <section aria-label="Title block" className="rounded-md border border-border">
          <p className="border-b border-border bg-muted/30 px-3 py-1 text-xs font-medium">
            Title block
          </p>
          <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-1 px-3 py-2">
            {b.fields.map((f, i) => (
              <Fragment key={i}>
                <dt className="text-muted-foreground">{f.name}</dt>
                <dd className="min-w-0 break-words">{f.value ?? ''}</dd>
              </Fragment>
            ))}
          </dl>
        </section>
      );
  }
}

/** A table: its caption above it, the Tables grid (read only). */
function TableBlock({ block }: { block: Extract<DoclangBlock, { el: 'table' }> }) {
  const doc = useMemo(() => tableDoc(block), [block]);
  const runs = tablePages(block.pages);
  const label = block.caption || 'Table';
  return (
    <section
      aria-label={label}
      className={cn('flex flex-col gap-1', block.furniture && 'opacity-70')}
    >
      {(block.caption || runs) && (
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
          {block.caption && <span className="font-medium">{block.caption}</span>}
          {runs && <span className="text-xs text-muted-foreground">{runs}</span>}
        </p>
      )}
      <div
        className="min-w-0 overflow-hidden rounded-md border border-border"
        style={{ height: tableHeight(block.rows.length) }}
      >
        <TableGrid
          doc={doc}
          onChange={noChange}
          readOnly
          viewer={{ label: `${label}: rows`, firstRowNumber: 1 }}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        {block.rows.length.toLocaleString()} row{block.rows.length === 1 ? '' : 's'}
        {block.cut ? `; ${block.cut} more column${block.cut === 1 ? '' : 's'} not shown` : ''}
      </p>
    </section>
  );
}

/** "Page 3 of 111", first, back, next, last; the pages not read, if any. */
function PagePager({
  at,
  pages,
  left,
  onPage,
}: {
  at: number;
  pages: number[];
  left: number;
  onPage: (page: number) => void;
}) {
  const last = pages.length - 1;
  const to = (i: number) => onPage(pages[Math.min(Math.max(i, 0), last)]!);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border bg-muted/30 px-3 py-1 text-xs text-muted-foreground">
      {left > 0 && (
        <span>
          {left.toLocaleString()} more page{left === 1 ? ' is' : 's are'} in the file: download it
          to read {left === 1 ? 'it' : 'them'}.
        </span>
      )}
      <div className="ml-auto flex items-center gap-1">
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="First page"
          disabled={at === 0}
          onClick={() => to(0)}
        >
          <ChevronsLeft />
        </Button>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Previous page"
          disabled={at === 0}
          onClick={() => to(at - 1)}
        >
          <ChevronLeft />
        </Button>
        <span className="px-1 tabular-nums" aria-live="polite" data-testid="doclang-page-text">
          Page {(pages[at] ?? 1).toLocaleString()} of {pages.length.toLocaleString()}
        </span>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Next page"
          disabled={at >= last}
          onClick={() => to(at + 1)}
        >
          <ChevronRight />
        </Button>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Last page"
          disabled={at >= last}
          onClick={() => to(last)}
        >
          <ChevronsRight />
        </Button>
      </div>
    </div>
  );
}
