/**
 * The pure parts of the DocLang viewer (file-doclang.tsx): the answer's
 * shape, the view in the URL, and a table as the grid's document. No React,
 * so each is tested on its own (file-doclang-model.test.ts).
 */
import type { TableDoc } from '@mantle/content-core/table-model';
import { toGridDoc } from './file-data-model';

/**
 * One block of a page, in reading order. LOCAL COPY of the brain's
 * `DoclangViewBlock` (mantle `packages/files/src/doclang-view.ts`), the
 * answer of GET /api/files/files/:id/doclang?read=1. The brain reads the
 * file with its one DocLang parser; the client only draws the blocks.
 */
export type DoclangBlock =
  | { el: 'heading'; level: number; text: string; furniture?: true }
  | { el: 'text'; kind: string; text: string; furniture?: true }
  | { el: 'item'; level: number; text: string; furniture?: true }
  | {
      el: 'table';
      id: string;
      caption: string;
      columns: string[];
      rows: string[][];
      pages: number[];
      cut?: number;
      furniture?: true;
    }
  | { el: 'table-on'; id: string; caption: string; from: number }
  | { el: 'picture'; kind: string | null; caption: string; text: string; src: string | null }
  | {
      el: 'fields';
      fields: { section: string | null; label: string; value: string; kind: string | null }[];
    }
  | { el: 'tags'; tags: { value: string; type: string | null; region: string | null }[] }
  | { el: 'title'; fields: { name: string; value: string | null }[] };

export type DoclangPage = { page: number; blocks: DoclangBlock[] };

/** GET /api/files/files/:id/doclang (`:id` the PDF): its `.dclg`, and with
 *  `?read=1` its pages. LOCAL COPY of the brain's `DoclangAnswer`. */
export type DoclangAnswer =
  | { kind: 'none' }
  | {
      kind: 'doclang';
      file: { id: string; filename: string; sizeBytes: number };
      /** Made from the PDF's bytes now. */
      current: boolean;
      view?: { version: string | null; pages: DoclangPage[]; pagesLeft: number };
    };

/** What the URL says about the DocLang view: off, or on at a page. */
export type DoclangUrl = { on: false } | { on: true; page: number };

export function readDoclangView(params: URLSearchParams): DoclangUrl {
  if (params.get('view') !== 'doclang') return { on: false };
  const n = Number(params.get('dlpage'));
  return { on: true, page: Number.isInteger(n) && n >= 1 ? n : 1 };
}

/** The query string with the DocLang view set at a page, or cleared. Page 1
 *  is the view's default, so it is not written. */
export function withDoclangView(params: URLSearchParams, next: DoclangUrl): string {
  const sp = new URLSearchParams(params.toString());
  sp.delete('dbtab');
  if (!next.on) {
    if (sp.get('view') === 'doclang') sp.delete('view');
    sp.delete('dlpage');
  } else {
    sp.set('view', 'doclang');
    if (next.page > 1) sp.set('dlpage', String(next.page));
    else sp.delete('dlpage');
  }
  return sp.toString();
}

/** The page shown: the one asked for, within the file's pages. */
export function pageIndex(pages: readonly DoclangPage[], asked: number): number {
  if (pages.length === 0) return 0;
  const at = pages.findIndex((p) => p.page === asked);
  return at >= 0 ? at : asked > pages[pages.length - 1]!.page ? pages.length - 1 : 0;
}

/** A table as the grid's read-only document. */
export function tableDoc(block: Extract<DoclangBlock, { el: 'table' }>): TableDoc {
  return toGridDoc(block.columns, block.rows);
}

/** The grid's row height, as the Tables grid estimates it. */
const ROW_PX = 34;
/** The tallest a table on a page grows before it scrolls inside. */
export const TABLE_MAX_PX = 420;

/** The height of a table's grid: its head and rows (one row for "No
 *  rows."), at most TABLE_MAX_PX. */
export function tableHeight(rows: number): number {
  return Math.min(ROW_PX * (Math.max(rows, 1) + 1) + 4, TABLE_MAX_PX);
}

/** "Pages 3 to 5" for a table that runs on, else null. */
export function tablePages(pages: readonly number[]): string | null {
  if (pages.length < 2) return null;
  return `Runs on pages ${pages[0]} to ${pages[pages.length - 1]}`;
}

/** The form fields grouped by section, in order: a new group where the
 *  section changes. */
export function fieldGroups<T extends { section: string | null }>(
  fields: readonly T[],
): { section: string | null; fields: T[] }[] {
  const out: { section: string | null; fields: T[] }[] = [];
  for (const f of fields) {
    const last = out[out.length - 1];
    if (last && last.section === f.section) last.fields.push(f);
    else out.push({ section: f.section, fields: [f] });
  }
  return out;
}

/** The text blocks drawn as written, in a monospace box. */
export const RAW_KINDS: ReadonlySet<string> = new Set(['code', 'formula']);
/** The text blocks drawn small: notes on the page, not its body. */
export const SMALL_KINDS: ReadonlySet<string> = new Set(['footnote', 'caption']);
