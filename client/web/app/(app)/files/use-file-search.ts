'use client';

import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { useTreeSearch } from '@/components/item-tree/use-tree-search';
import { useListWorkspace } from '@/components/workspaces/use-list-workspace';
import type { FileSearchHit } from './files-shared';

/**
 * The left pane's search: ONE input, two behaviours.
 *
 * The tree filters instantly on every keystroke — pure client work, the whole
 * tree is already here — while content search fires debounced against
 * /api/search, which ranks by meaning rather than filename, so a
 * metadata-only file matches on its name-spine.
 */

/** Below this the input is treated as "not searching yet": one or two
 *  characters match most of a brain and the debounce would fire on every
 *  keystroke of a word someone is still typing. */
export const MIN_QUERY = 2;

/** Is this query long enough to search on? Trimmed, because a space is not a
 *  search and the input keeps whatever was typed. */
export function isSearchActive(query: string): boolean {
  return query.trim().length >= MIN_QUERY;
}

/** `ws`: the switcher's workspace. It narrows nothing: the brain searches
 *  every workspace the login reads and puts its hits first (task f26a516e). */
export function searchUrl(query: string, ws: string | null = null): string {
  const tail = ws ? `&ws=${encodeURIComponent(ws)}` : '';
  return `/api/search?q=${encodeURIComponent(query.trim())}&branch=files&limit=30${tail}`;
}

/** Folders surface through the filtered tree, so the results list is files. */
export function fileHitsOnly(results: FileSearchHit[]): FileSearchHit[] {
  return results.filter((r) => r.type === 'file');
}

/** What the results pane says when the search call failed. Before this a
 *  failed search showed as "Nothing matched", which is a different fact. */
export function searchErrorText(e: unknown): string {
  const why = e instanceof Error && e.message ? e.message : '';
  return why ? `The search failed: ${why}` : 'The search failed.';
}

export type FileSearch = {
  query: string;
  setQuery: (q: string) => void;
  /** Null until a search has run — distinct from `[]`, which means "ran, found
   *  nothing" and is what the empty state keys off. */
  hits: FileSearchHit[] | null;
  searching: boolean;
  active: boolean;
  /** Set when the last search call failed; `hits` is null then. */
  error: string | null;
  /** Run the same search again (the Retry button of the failed state). */
  retry: () => void;
};

export function useFileSearch(): FileSearch {
  // In the URL (?q=), as on every tree screen: a link, a reload or Back keeps it.
  const [query, setQuery] = useTreeSearch();
  const [hits, setHits] = useState<FileSearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Which search is current. Clearing the debounce timer cancels a request
  // that has not started, but not one already in flight — so a slow answer for
  // "abc" could land after a fast one for "abcd" and put the wrong results on
  // screen. The generation is checked before anything is published.
  const generation = useRef(0);
  const ws = useListWorkspace();

  useEffect(() => {
    const mine = ++generation.current;
    if (!isSearchActive(query)) {
      setHits(null);
      setError(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    setError(null);
    const t = setTimeout(async () => {
      try {
        const res = await apiFetch<{ results: FileSearchHit[] }>(searchUrl(query, ws));
        if (generation.current !== mine) return;
        setHits(fileHitsOnly(res.results));
      } catch (e) {
        if (generation.current !== mine) return;
        setHits(null);
        setError(searchErrorText(e));
      } finally {
        if (generation.current === mine) setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query, ws, attempt]);

  return {
    query,
    setQuery,
    hits,
    searching,
    active: isSearchActive(query),
    error,
    retry: () => setAttempt((n) => n + 1),
  };
}
