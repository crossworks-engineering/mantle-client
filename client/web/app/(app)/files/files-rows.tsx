'use client';

/**
 * One file in the Files folder view: a thumbnail tile (grid) and a table
 * row (list). Both draw the same marks in the same places: the status
 * badge on the icon (file-status-badge.tsx), the history mark by the name
 * or on the meta line (file history), and the file's one menu (`menu`,
 * a FileRowMenu the caller builds once for both). A right-click opens
 * that menu; a click opens the file, cmd/ctrl or shift picks.
 */
import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronsRight, EyeOff } from 'lucide-react';
import { KIND_TINT, describeFile } from '@mantle/web-ui/lib/mime-label';
import { cn } from '@mantle/web-ui/lib/utils';
import { Checkbox } from '@mantle/web-ui/ui/checkbox';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { WorkspaceChips } from '@/components/share/workspace-chips';
import { HistoryMark } from '@/components/file-history/history-mark';
import { ExtractionBadge } from './extraction-badge';
import { FileStatusBadge } from './file-status-badge';
import { fmtRelative, fmtSize, isPagePicture, pictureFileId, type FileRow } from './files-shared';

type FileItemProps = {
  file: FileRow;
  picked?: boolean;
  /** The folder reads its files by name only (its own or an inherited rule). */
  folderNameOnly?: boolean;
  onClick: (e: React.MouseEvent) => void;
  /** The file's box: picks it, Shift picks the range. Left out: the list is
   *  read only (a shared workspace) and has no boxes. */
  onPick?: (range: boolean) => void;
  /** Shift+Space on the box. */
  onRangeKey?: (e: React.KeyboardEvent) => void;
  /** A right-click opens the file's menu. */
  onMenu?: () => void;
  /** The file's menu (FileRowMenu); a read only list has none. */
  menu?: ReactNode;
};

/** Read by name only: set on the file, or the folder's rule. */
const nameOnly = (f: FileRow, folderNameOnly: boolean) =>
  f.indexing === 'metadata' || f.indexingApplied === 'metadata' || (!f.indexing && folderNameOnly);

const contextMenu = (onMenu: (() => void) | undefined) =>
  onMenu &&
  ((e: React.MouseEvent) => {
    e.preventDefault();
    onMenu();
  });

/** A thumbnail tile. A file with a picture (an image, or a drawing with its
 *  reader's render, or a PDF by its page 1: pictureFileId) loads ?thumb=1 (cached 512px JPEG
 *  server-side); a 404 (render failed) flips the tile to the type icon. The
 *  box is top-left, the menu top-right, the status badge at the thumbnail's
 *  foot, so none of them cover another. */
export function FileTile({
  file: f,
  picked = false,
  folderNameOnly = false,
  onClick,
  onPick,
  onRangeKey,
  onMenu,
  menu,
  thumbUrl,
  picking = false,
}: FileItemProps & {
  /** The thumbnail's URL (with the asset token), of the file's picture
   *  (pictureFileId); null for a file with none. */
  thumbUrl: string | null;
  /** A pick is on: every box shows. */
  picking?: boolean;
}) {
  const described = describeFile(f.mimeType, f.filename);
  const TypeIcon = described.icon;
  const hasPicture = thumbUrl !== null;
  // A photo is its own picture and fills the tile. A drawing's render and a
  // page (a PDF's or a TIFF's page 1) show whole.
  const photo = pictureFileId(f) === f.id && !isPagePicture(f.mimeType);
  return (
    <div className="group relative" onContextMenu={contextMenu(onMenu)}>
      <RowButton
        onClick={onClick}
        onMouseDown={(e) => e.shiftKey && e.preventDefault()}
        data-mark-id={f.id}
        data-mark-kind="file"
        data-mark-label={f.filename}
        title={`${f.filename}, ${described.label}, ${fmtSize(f.sizeBytes)}`}
        className={cn(
          'flex w-full flex-col overflow-hidden rounded-md border bg-card text-left hover:shadow-sm',
          picked
            ? 'border-primary ring-2 ring-primary/40'
            : 'border-border hover:border-primary/40',
        )}
      >
        <span className="relative flex aspect-square w-full items-center justify-center overflow-hidden bg-muted/40">
          <FileStatusBadge
            status={f.status}
            extraction={f.extraction}
            size="lg"
            className="top-auto bottom-1.5 right-1.5 z-10"
          />
          {hasPicture ? (
            // eslint-disable-next-line @next/next/no-img-element -- authed same-origin thumbnail; next/image can't carry the asset token
            <img
              src={thumbUrl}
              alt=""
              loading="lazy"
              draggable={false}
              // A photo fills the tile; a drawing's render and a page show
              // whole, so the sheet reads at a glance.
              className={cn('h-full w-full', photo ? 'object-cover' : 'object-contain')}
              onError={(e) => {
                // Swap to the icon fallback: hide the img, reveal the sibling icon span.
                e.currentTarget.style.display = 'none';
                e.currentTarget.nextElementSibling?.classList.remove('hidden');
              }}
            />
          ) : null}
          <span
            className={
              hasPicture ? 'hidden items-center justify-center' : 'flex items-center justify-center'
            }
          >
            <TypeIcon aria-hidden className={`size-10 ${KIND_TINT[described.kind]}`} />
          </span>
        </span>
        <span className="flex flex-col gap-0.5 px-2 py-1.5">
          <span className="flex min-w-0 items-center gap-1">
            <span className="min-w-0 truncate text-xs font-medium">{f.filename}</span>
            <WorkspaceChips item={f} />
          </span>
          <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
            {fmtSize(f.sizeBytes)}
            <HistoryMark versions={f.versions} />
            {nameOnly(f, folderNameOnly) && (
              <span className="inline-flex items-center gap-0.5">
                <EyeOff className="size-2.5" /> name only
              </span>
            )}
            <ExtractionBadge x={f.extraction} compact />
          </span>
        </span>
      </RowButton>
      {onPick && (
        <Checkbox
          aria-label={`Select ${f.filename}`}
          checked={picked}
          onClick={(e) => {
            e.preventDefault();
            onPick(e.shiftKey);
          }}
          onKeyDown={onRangeKey}
          className={cn(
            'absolute left-2 top-2 bg-background shadow-sm',
            !picked &&
              !picking &&
              'opacity-0 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100',
          )}
        />
      )}
      {menu}
    </div>
  );
}

/** A row of the list. The status badge sits on the type icon, the history
 *  mark after the extension, so the two never meet. */
export function FileListRow({
  file: f,
  picked = false,
  folderNameOnly = false,
  onClick,
  onPick,
  onRangeKey,
  onMenu,
  menu,
}: FileItemProps) {
  // MIME first, filename as tie-breaker: files uploaded before the server's
  // mime map learned audio/video/archives are stored as octet-stream, and
  // the extension still names them correctly.
  const described = describeFile(f.mimeType, f.filename);
  const TypeIcon = described.icon;
  return (
    <tr
      className={cn('group', picked ? 'bg-primary/5' : 'hover:bg-muted/30')}
      onContextMenu={contextMenu(onMenu)}
    >
      {onPick && (
        <td className="px-3 py-2">
          <Checkbox
            aria-label={`Select ${f.filename}`}
            checked={picked}
            onClick={(e) => {
              // Shift on the box picks the range too.
              e.preventDefault();
              onPick(e.shiftKey);
            }}
            onKeyDown={onRangeKey}
          />
        </td>
      )}
      <td className="px-3 py-2">
        <RowButton
          onClick={onClick}
          onMouseDown={(e) => e.shiftKey && e.preventDefault()}
          data-mark-id={f.id}
          data-mark-kind="file"
          data-mark-label={f.filename}
          className="flex items-center gap-2 text-left hover:underline"
        >
          <span className="relative inline-flex shrink-0">
            <TypeIcon aria-hidden className={`size-4 shrink-0 ${KIND_TINT[described.kind]}`} />
            <FileStatusBadge status={f.status} extraction={f.extraction} />
          </span>
          <span className="font-medium">{f.filename}</span>
          <span
            title={described.label}
            className="text-[10px] uppercase tracking-wider text-muted-foreground"
          >
            {f.extension}
          </span>
          <HistoryMark versions={f.versions} />
          {nameOnly(f, folderNameOnly) && (
            <span
              title={
                f.indexing === 'metadata'
                  ? 'Name-only: content not indexed (set on this file)'
                  : 'Name-only: content not indexed (inherited from the folder)'
              }
              className="inline-flex items-center gap-0.5 rounded-sm bg-muted px-1 text-[10px] text-muted-foreground"
            >
              <EyeOff className="size-3 shrink-0" /> name only
            </span>
          )}
          <ExtractionBadge x={f.extraction} />
          {f.summary &&
            f.indexingApplied !== 'metadata' &&
            (!f.extraction || f.extraction.state === 'indexed') && (
              <span
                title="Indexed, summary ready"
                className="inline-flex items-center text-primary-ink"
              >
                <ChevronsRight className="size-3.5 shrink-0" />
              </span>
            )}
        </RowButton>
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
        {described.label}
      </td>
      <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
        {fmtSize(f.sizeBytes)}
      </td>
      <td className="max-w-[40ch] truncate px-3 py-2 text-xs text-muted-foreground">
        {f.summary ?? <span className="italic">—</span>}
      </td>
      <td className="px-3 py-2 text-xs text-muted-foreground">{fmtRelative(f.updatedAt)}</td>
      {menu && <td className="px-3 py-2 text-right">{menu}</td>}
    </tr>
  );
}

/** What a file list sorts by. */
export type FileSortKey = 'name' | 'type' | 'size' | 'modified';
export type FileSort = { key: FileSortKey; dir: 'asc' | 'desc' };

/** The sort after a click on a column: the other way round, or that column. */
export function nextFileSort(prev: FileSort, key: FileSortKey): FileSort {
  return prev.key === key
    ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
    : // Size and recency are usually asked as "biggest / newest first".
      { key, dir: key === 'size' || key === 'modified' ? 'desc' : 'asc' };
}

/** `files` in the order of `sort`; the same type sorts by name, so the order
 *  is stable and scannable. */
export function sortFiles(files: readonly FileRow[], sort: FileSort): FileRow[] {
  const dir = sort.dir === 'asc' ? 1 : -1;
  const label = (f: FileRow) => describeFile(f.mimeType, f.filename).label;
  return [...files].sort((a, b) => {
    switch (sort.key) {
      case 'size':
        return (a.sizeBytes - b.sizeBytes) * dir;
      case 'modified':
        return (Date.parse(a.updatedAt) - Date.parse(b.updatedAt)) * dir;
      case 'type': {
        const c = label(a).localeCompare(label(b));
        return (c !== 0 ? c : a.filename.localeCompare(b.filename)) * dir;
      }
      default:
        return a.filename.localeCompare(b.filename, undefined, { numeric: true }) * dir;
    }
  });
}

/** The list's table: its head (a click sorts) over the FileListRow rows. */
export function FileTable({
  sort,
  onSort,
  select,
  children,
}: {
  sort: FileSort;
  onSort: (key: FileSortKey) => void;
  /** The box over the rows' own boxes. Left out: a read only list, whose
   *  rows have no box and no menu. */
  select?: ReactNode;
  children: ReactNode;
}) {
  const column = (key: FileSortKey, label: string, right = false) => (
    <th className={cn('px-3 py-2', right ? 'text-right' : 'text-left')}>
      <RowButton
        onClick={() => onSort(key)}
        className={cn(
          'inline-flex items-center gap-1 uppercase tracking-wider hover:text-foreground',
          right && 'flex-row-reverse',
        )}
      >
        {label}
        {sort.key === key &&
          (sort.dir === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
      </RowButton>
    </th>
  );
  return (
    <table className="w-full text-sm">
      <thead className="bg-muted/30 text-xs uppercase tracking-wider text-muted-foreground">
        <tr>
          {select && <th className="w-8 px-3 py-2">{select}</th>}
          {column('name', 'Name')}
          {column('type', 'Type')}
          {column('size', 'Size', true)}
          <th className="px-3 py-2 text-left">Summary</th>
          {column('modified', 'Modified')}
          {select && <th className="w-10 px-3 py-2" aria-label="Actions" />}
        </tr>
      </thead>
      <tbody className="divide-y divide-border">{children}</tbody>
    </table>
  );
}
