/**
 * A folder's files in pages (product audit T4): GET
 * /api/files/files?parent=<path>&limit=<n>&cursor=<c> answers
 * { files, nextCursor }, one page in name order; nextCursor null is the last
 * page. A missing nextCursor is the end too.
 */
import { apiFetch } from '@mantle/web-ui/api-fetch';

/** One page of a folder's file list, as the server answers it. */
export type FolderFilesPage<T> = { files: T[]; nextCursor?: string | null };

/** The list's URL for one page. */
export function folderFilesUrl(parentPath: string, limit: number, cursor?: string | null): string {
  const q = new URLSearchParams({ parent: parentPath, limit: String(limit) });
  if (cursor) q.set('cursor', cursor);
  return `/api/files/files?${q.toString()}`;
}

/** The cursor of the page after this one; undefined at the end. */
export function nextFolderCursor(page: FolderFilesPage<unknown>): string | undefined {
  return page.nextCursor ?? undefined;
}

/**
 * The first file of a folder that `match` accepts, reading page after page
 * until one does or the last page is read: a name on page 2 must not pass a
 * check in silence. Null when no file matches.
 */
export async function findInFolder<T>(
  parentPath: string,
  match: (file: T) => boolean,
  limit = 1000,
  fetchPage: (url: string) => Promise<FolderFilesPage<T>> = (url) => apiFetch(url),
): Promise<T | null> {
  let cursor: string | undefined;
  do {
    const page = await fetchPage(folderFilesUrl(parentPath, limit, cursor));
    const hit = page.files.find(match);
    if (hit) return hit;
    cursor = nextFolderCursor(page);
  } while (cursor);
  return null;
}
