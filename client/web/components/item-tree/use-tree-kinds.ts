'use client';

import { useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import type { Shell } from '@mantle/client-types';
import { isTreeKind, TREE_KIND_SPECS, TREE_KINDS, type TreeKind } from '@mantle/web-ui/types/tree';

/** The kinds a shell payload names, ignoring anything this client does not
 *  know; [] when it names none. */
export function treeKindsOf(shell: { treeKinds?: unknown } | null | undefined): TreeKind[] {
  const raw = shell?.treeKinds;
  return Array.isArray(raw) ? raw.filter(isTreeKind) : [];
}

/** The kinds a member browses as a read-only tree: `treeKinds` on the one
 *  shell (GET /api/shell names the reader kinds for a member, W5c contract).
 *  Reads the shell the app frame already fetched (the frame renders only once
 *  /api/shell has answered); never fetches it again from here. Undefined
 *  until it is known. */
export function useReaderTreeKinds(): TreeKind[] | undefined {
  const { data } = useQuery({
    queryKey: ['shell'],
    queryFn: () => apiFetch<Shell>('/api/shell'),
    enabled: false,
    select: (d: Shell) => treeKindsOf(d),
  });
  // Not known while the server renders and the page hydrates: the server has
  // no shell, and a screen that chose the tree from the browser's cached one
  // would not match what the server drew.
  const hydrated = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
  return hydrated ? data : undefined;
}

const noSubscribe = () => () => {};

/** Whether that shell names `kind`. */
export function useReaderTreeServes(kind: TreeKind | null): boolean | undefined {
  const kinds = useReaderTreeKinds();
  return kinds === undefined ? undefined : kind !== null && kinds.includes(kind);
}

/** The tree kind whose items are of this node type (a Library kind: note,
 *  file, draw, table), or null. */
export function treeKindOfItem(nodeType: string): TreeKind | null {
  return TREE_KINDS.find((k) => TREE_KIND_SPECS[k].nodeType === nodeType) ?? null;
}
