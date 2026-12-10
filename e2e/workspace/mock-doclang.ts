import { readFileSync } from 'node:fs';
import type { Page, Route } from '@playwright/test';
import { FILE } from './mock-workspace-api';

/**
 * A made-up PDF with a DocLang file (`.dclg`), for the Files screen's
 * DocLang view (file-doclang.tsx). Every name and value is invented.
 * `doclang-sample.dclg` is the file; `doclang-sample.view.json` is what the
 * brain answers for it on GET /api/files/files/:id/doclang?read=1 (its
 * doclangView, mantle packages/files/src/doclang-view.ts, run on the
 * sample). The routes are the browser's own (page.route), so the shared
 * mock brain stays as it is for every other spec.
 */
export const PDF_FILE = {
  id: '6d6d6d6d-6d6d-46d6-86d6-6d6d6d6d6d6d',
  filename: 'cooling-water-manual.pdf',
  parentPath: FILE.parentPath,
} as const;
export const DCLG_FILE = {
  id: '6e6e6e6e-6e6e-46e6-86e6-6e6e6e6e6e6e',
  filename: 'cooling-water-manual.dclg',
} as const;

const SAMPLE = readFileSync(new URL('./doclang-sample.dclg', import.meta.url), 'utf8');
const VIEW = JSON.parse(
  readFileSync(new URL('./doclang-sample.view.json', import.meta.url), 'utf8'),
) as unknown;

export type DoclangOptions = {
  /** No `.dclg` the login reads: the brain answers `none`. */
  none?: boolean;
  /** Made from an older version of the PDF. */
  stale?: boolean;
};

/** Answer the PDF's list row, detail, DocLang view and the `.dclg` bytes in
 *  the browser. */
export async function routeDoclang(page: Page, opts: DoclangOptions = {}): Promise<void> {
  const now = new Date().toISOString();
  const row = {
    id: PDF_FILE.id,
    parentPath: PDF_FILE.parentPath,
    filename: PDF_FILE.filename,
    extension: 'pdf',
    mimeType: 'application/pdf',
    sizeBytes: 81920,
    isText: false,
    summary: null,
    indexing: null,
    indexingApplied: null,
    createdAt: now,
    updatedAt: now,
    mayEdit: false,
    mayManage: false,
    dataView: true,
  };
  const file = {
    id: DCLG_FILE.id,
    filename: DCLG_FILE.filename,
    sizeBytes: Buffer.byteLength(SAMPLE),
  };
  await page.route(
    (u) => u.pathname === '/api/files/files',
    async (route: Route) => {
      const req = route.request();
      const u = new URL(req.url());
      if (req.method() !== 'GET' || u.searchParams.get('parent') !== PDF_FILE.parentPath) {
        return route.fallback();
      }
      const got = await route.fetch();
      const body = (await got.json()) as { files: unknown[] };
      return route.fulfill({ json: { files: [...body.files, row] } });
    },
  );
  await page.route(
    (u) => u.pathname === `/api/files/files/${PDF_FILE.id}`,
    async (route: Route) => {
      if (new URL(route.request().url()).search) {
        return route.fulfill({ status: 404, json: { error: 'not found' } });
      }
      return route.fulfill({ json: { file: row } });
    },
  );
  await page.route(
    (u) => u.pathname === `/api/files/files/${PDF_FILE.id}/doclang`,
    async (route: Route) => {
      if (opts.none) return route.fulfill({ json: { kind: 'none' } });
      const read = new URL(route.request().url()).searchParams.get('read') === '1';
      return route.fulfill({
        json: { kind: 'doclang', file, current: !opts.stale, ...(read ? { view: VIEW } : {}) },
      });
    },
  );
  await page.route(
    (u) => u.pathname === `/api/files/files/${DCLG_FILE.id}`,
    async (route: Route) =>
      route.fulfill({
        body: SAMPLE,
        headers: {
          'content-type': 'application/octet-stream',
          'content-disposition': `attachment; filename="${DCLG_FILE.filename}"`,
        },
      }),
  );
}
