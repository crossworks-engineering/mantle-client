/**
 * The Files views' folder list in pages (product audit T4; the wire rules
 * are in lib/folder-files.ts).
 */
import { useEffect, useMemo, useRef } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { Button } from '@mantle/web-ui/ui/button';
import { cn } from '@mantle/web-ui/lib/utils';

import { folderFilesUrl, nextFolderCursor, type FolderFilesPage } from '@/lib/folder-files';

import type { FileRow } from './files-shared';

/**
 * A folder's files, a page at a time. `files` holds every page read so far;
 * `more` asks for the next one (a no-op while one is on its way or at the
 * end); `all` reads the rest and answers the whole folder (null when a
 * page fails or the folder changed meanwhile), for a sort or a select-all,
 * which need the whole folder. `key` names the cache: one shape per key.
 */
export function useFolderFiles(
  key: 'list' | 'pane',
  path: string,
  limit: number,
  options: { enabled?: boolean; keepPrevious?: boolean } = {},
) {
  const q = useInfiniteQuery({
    queryKey: ['files', key, path],
    queryFn: ({ pageParam }) =>
      apiFetch<FolderFilesPage<FileRow>>(folderFilesUrl(path, limit, pageParam)),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextFolderCursor,
    enabled: options.enabled ?? true,
    placeholderData: options.keepPrevious ? (prev) => prev : undefined,
  });
  const files = useMemo(() => q.data?.pages.flatMap((p) => p.files) ?? null, [q.data]);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = q;
  // The folder on screen now: all() answers null when it changed meanwhile.
  const pathNow = useRef(path);
  pathNow.current = path;
  const more = () => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  };
  const all = async (): Promise<FileRow[] | null> => {
    const start = path;
    let r = await fetchNextPage();
    while (!r.isError && r.hasNextPage && pathNow.current === start) r = await fetchNextPage();
    if (r.isError || pathNow.current !== start) return null;
    return r.data?.pages.flatMap((p) => p.files) ?? null;
  };
  return { query: q, files, hasMore: hasNextPage, loadingMore: isFetchingNextPage, more, all };
}

/**
 * The row after the last file of a list with more to load: it asks for the
 * next page when it scrolls into view, and again when a page lands while it
 * is still in view (`count` changes). A button does the same, for
 * a keyboard or a list that does not scroll.
 */
export function MoreFiles({
  count,
  loading,
  onMore,
  className,
}: {
  count: number;
  loading: boolean;
  onMore: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onMore);
  cb.current = onMore;
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) cb.current();
    });
    io.observe(el);
    return () => io.disconnect();
  }, [count]);
  return (
    <div ref={ref} className={cn('flex justify-center py-2', className)}>
      <Button variant="ghost" size="sm" disabled={loading} onClick={() => cb.current()}>
        {loading ? 'Loading more files' : 'Load more files'}
      </Button>
    </div>
  );
}
