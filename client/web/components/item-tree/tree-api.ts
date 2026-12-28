/**
 * The item tree's wire: query keys, URLs and writes for /api/tree (the brain's
 * docs/folder-tree.md). Everything a kind's tree caches sits under
 * `['tree', kind]`, so one invalidation refreshes every open folder, the
 * flat views and the pins together.
 */
import { sharedRead } from '@/components/shared/shared-queries';
import { sharedRefOf, type SharedRef } from '@/lib/shared-boxes';
import { openedIds, recordOpened } from '@/lib/shared-opens';
import { noteListAnswer } from '@/lib/workspace-filter';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import type { AppTint } from '@mantle/client-types/app-nav';
import type {
  TreeFilter,
  TreeFolder,
  TreeFolderPage,
  TreeKind,
  TreeMarkList,
  TreeMarkView,
  TreeSearchResult,
  TreeSort,
  TreeTagList,
} from '@mantle/web-ui/types/tree';

/** Who writes, and this brain's own tree: /api/tree, which every login reads
 *  and writes in its own scope (W6b). */
export type TreeWriter = 'owner';

const BASE: Record<TreeWriter, string> = {
  owner: '/api/tree',
};

/**
 * Where the tree is read. `owner`: this brain's own. `shared:<box>.<workspace>`:
 * a workspace another box shares (lib/shared-boxes.ts), read only and live
 * from that box by its `tree_folder_items` tool, which answers in the same
 * shapes.
 */
export type TreeSource = TreeWriter | `shared:${string}`;

const SHARED = 'shared:';
export const sharedSource = (at: SharedRef): TreeSource => `${SHARED}${at.box}.${at.ws}`;

/** One list of a shared workspace's items. */
function readShared<T>(
  source: TreeSource,
  kind: TreeKind,
  args: { view: 'folder' | 'names' | 'tags' } & Record<string, unknown>,
): Promise<T> {
  const at = sharedRefOf(source.slice(SHARED.length));
  if (!at) return Promise.reject(new Error(`${source}: not a shared workspace`));
  const given = Object.entries(args).filter(([, v]) => v !== null && v !== undefined && v !== '');
  return sharedRead<T>(at, 'tree_folder_items', { kind, ...Object.fromEntries(given) });
}

/** The cache scope of a kind's tree: the kind for the owner, prefixed for a
 *  reader, so the two never share a cached folder. */
export const treeScope = (kind: TreeKind, source: TreeSource = 'owner'): string =>
  source === 'owner' ? kind : `${source}:${kind}`;

export const treeKey = (kind: TreeKind, source: TreeSource = 'owner') =>
  ['tree', treeScope(kind, source)] as const;

/** `ws`: the switcher's workspace (W5b; null = all). It ends every list key,
 *  so a switch loads the lists again and a `['tree', scope]` refresh still
 *  reaches them all. Only the owner's tree takes it. */
export const folderKey = (
  kind: TreeKind,
  folderId: string | null,
  sort: TreeSort,
  source: TreeSource = 'owner',
  ws: string | null = null,
) => ['tree', treeScope(kind, source), 'folder', folderId ?? 'root', sort, ws ?? 'all'] as const;

export const searchKey = (
  kind: TreeKind,
  q: string,
  filter: TreeFilter = {},
  source: TreeSource = 'owner',
  ws: string | null = null,
) => ['tree', treeScope(kind, source), 'search', q, filter.tag ?? null, ws ?? 'all'] as const;

/** `ws`: the switcher's workspace (null = all), as on the folder and
 *  search keys: the tag counts follow it. */
export const tagsKey = (kind: TreeKind, ws: string | null = null, source: TreeSource = 'owner') =>
  ['tree', treeScope(kind, source), 'tags', ws ?? 'all'] as const;

export const marksKey = (kind: TreeKind, view: TreeMarkView, source: TreeSource = 'owner') =>
  ['tree', treeScope(kind, source), 'marks', view] as const;

function query(params: Record<string, string | null | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export function folderUrl(
  kind: TreeKind,
  folderId: string | null,
  sort: TreeSort,
  cursor: string | null,
  source: TreeWriter = 'owner',
  ws: string | null = null,
): string {
  return `${BASE[source]}/${kind}${query({ folder: folderId, sort, cursor, ws })}`;
}

/** An empty `q` is the A to Z view: every item by name, no folders. A
 *  filter narrows the items and drops the folders. A search with a term
 *  asks `across` (brain task f26a516e): every workspace the login reads,
 *  the switcher's workspace (`ws`) first, each item naming the workspace it
 *  opens in. */
export function searchUrl(
  kind: TreeKind,
  q: string,
  cursor: string | null,
  filter: TreeFilter = {},
  source: TreeWriter = 'owner',
  ws: string | null = null,
): string {
  // The level filter is gone (W5b2 contract 29): `ws` narrows by workspace.
  // Across also brings matching folders under a workspace (a folders-only picker gets them): intended.
  const across = ws && q.trim() ? '1' : null;
  const rest = query({ cursor, tag: filter.tag, ws, across }).replace(/^\?/, '&');
  return `${BASE[source]}/${kind}/search?q=${encodeURIComponent(q.trim())}${rest}`;
}

export function marksUrl(kind: TreeKind, view: TreeMarkView): string {
  return `/api/tree/${kind}/marks?view=${view}`;
}

export const fetchFolderPage = (
  kind: TreeKind,
  folderId: string | null,
  sort: TreeSort,
  cursor: string | null,
  source: TreeSource = 'owner',
  ws: string | null = null,
): Promise<TreeFolderPage> => {
  if (source !== 'owner') {
    return readShared(source, kind, { view: 'folder', folder_id: folderId, sort, cursor });
  }
  const url = folderUrl(kind, folderId, sort, cursor, source, ws);
  return apiFetch<TreeFolderPage>(url).then((r) => noteListAnswer(r, ws));
};

export const fetchSearch = (
  kind: TreeKind,
  q: string,
  cursor: string | null,
  filter: TreeFilter = {},
  source: TreeSource = 'owner',
  ws: string | null = null,
): Promise<TreeSearchResult> => {
  if (source !== 'owner') {
    return readShared(source, kind, { view: 'names', q: q.trim(), tag: filter.tag, cursor });
  }
  const url = searchUrl(kind, q, cursor, filter, source, ws);
  return apiFetch<TreeSearchResult>(url).then((r) => noteListAnswer(r, ws));
};

export function tagsUrl(kind: TreeKind, ws: string | null = null): string {
  return `/api/tree/${kind}/tags${query({ ws })}`;
}

/** The tags of a kind's items, counted in the switcher's workspace when
 *  one is picked (the brain's `?ws=` on /tags). */
export const fetchTags = (
  kind: TreeKind,
  ws: string | null = null,
  source: TreeSource = 'owner',
): Promise<TreeTagList> =>
  source === 'owner'
    ? apiFetch<TreeTagList>(tagsUrl(kind, ws)).then((r) => noteListAnswer(r, ws))
    : readShared(source, kind, { view: 'tags' });

/** A shared workspace's marks are this browser's (lib/shared-opens.ts): it
 *  keeps the ids, and the box is asked for the items themselves. */
export async function fetchMarks(
  kind: TreeKind,
  view: TreeMarkView,
  source: TreeSource = 'owner',
): Promise<TreeMarkList> {
  if (source === 'owner') return apiFetch<TreeMarkList>(marksUrl(kind, view));
  const ids = openedIds(treeScope(kind, source), view);
  if (ids.length === 0) return { kind, view, items: [] };
  const found = await readShared<TreeSearchResult>(source, kind, {
    view: 'names',
    ids,
    limit: ids.length,
  });
  return { kind, view, items: ids.flatMap((id) => found.items.find((i) => i.id === id) ?? []) };
}

export type TreeFolderPatch = {
  name?: string;
  icon?: string | null;
  color?: string | null;
  /** Move under this folder; null = the top level. */
  parentId?: string | null;
  /** Place directly after this sibling; null = first. */
  after?: string | null;
  /** Go ahead although it changes who can see items (else a visibility
   *  refusal, 409). */
  confirm?: boolean;
  /** With `confirm`: the `total` the dialog showed; a different change now is
   *  refused again with the new list. */
  seen?: number;
};

/** A new folder's look, chosen in the create dialog: only what was set. */
export type TreeFolderLook = { icon?: string; color?: AppTint | null };

/** The look goes in the same POST, so a folder with a face is one write. */
export const createTreeFolder = (
  kind: TreeKind,
  parentId: string | null,
  name: string,
  source: TreeWriter = 'owner',
  look: TreeFolderLook = {},
) =>
  apiSend<{ folder: TreeFolder }>(`${BASE[source]}/${kind}/folders`, 'POST', {
    parentId,
    name,
    ...(look.icon ? { icon: look.icon } : {}),
    ...(look.color ? { color: look.color } : {}),
  }).then((r) => r.folder);

export const patchTreeFolder = (
  kind: TreeKind,
  id: string,
  patch: TreeFolderPatch,
  source: TreeWriter = 'owner',
): Promise<TreeFolder> =>
  apiSend<{ folder: TreeFolder }>(`${BASE[source]}/${kind}/folders/${id}`, 'PATCH', patch).then(
    (r) => r.folder,
  );

/** What the folder holds moves up to its parent first; a name clash there is
 *  a 409 and nothing moves, and so is a lift that changes who can see
 *  something, until it is repeated with `confirm` (and `seen`, the total the
 *  dialog showed). */
export const deleteTreeFolder = (
  kind: TreeKind,
  id: string,
  confirm = false,
  source: TreeWriter = 'owner',
  seen?: number,
) =>
  apiSend<{ ok: true }>(
    `${BASE[source]}/${kind}/folders/${id}${
      confirm ? `?confirm=true${seen !== undefined ? `&seen=${seen}` : ''}` : ''
    }`,
    'DELETE',
  );

export type TreeMoveResult = { moved: number; failed: Array<{ id: string; error: string }> };

/** Refused whole (nothing moves) when it changes who can see any of them,
 *  until it is repeated with `confirm` (and `seen`, the total shown). */
export const moveTreeItems = (
  kind: TreeKind,
  ids: string[],
  folderId: string | null,
  confirm = false,
  source: TreeWriter = 'owner',
  seen?: number,
) =>
  apiSend<TreeMoveResult>(`${BASE[source]}/${kind}/move`, 'POST', {
    ids,
    folderId,
    ...(confirm ? { confirm: true, ...(seen !== undefined ? { seen } : {}) } : {}),
  });

/** The most ids one move call takes (the brain's own cap, and the cap of
 *  its move preview). */
export const MOVE_BATCH = 200;

/** `list` in runs of at most `size`, in order. */
export function batchesOf<T>(list: readonly T[], size = MOVE_BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** What a move in runs has done so far: the runs that went through, what
 *  moved and what failed. Kept across a confirm's repeat and a refusal, so
 *  nothing an earlier run did is lost when a later one throws. */
export type MoveProgress = { done: Set<number>; moved: number; failed: TreeMoveResult['failed'] };

export const moveProgress = (): MoveProgress => ({ done: new Set(), moved: 0, failed: [] });

/** The ids a move has not moved yet: those that failed, and every id of a
 *  run not yet done. */
export function movesLeft(ids: readonly string[], progress: MoveProgress): string[] {
  const failed = new Set(progress.failed.map((f) => f.id));
  return batchesOf(ids).flatMap((run, i) =>
    progress.done.has(i) ? run.filter((id) => failed.has(id)) : run,
  );
}

/**
 * A move of any number of items, MOVE_BATCH per call, one call after the
 * other; `progress` gathers what moved and failed and the runs done, so a
 * repeat (after the visibility confirm a later run asked for) sends only
 * the runs still to go. A confirm answers the run that asked for it, the
 * first not yet done: only that run carries `confirm` and `seen`; every
 * later run goes plain and asks for itself.
 */
export async function moveTreeItemsBatched(
  kind: TreeKind,
  ids: readonly string[],
  folderId: string | null,
  progress: MoveProgress,
  confirm = false,
  source: TreeWriter = 'owner',
  seen?: number,
): Promise<TreeMoveResult> {
  const runs = batchesOf(ids);
  let ask = confirm;
  for (let i = 0; i < runs.length; i++) {
    if (progress.done.has(i)) continue;
    const res = await moveTreeItems(kind, runs[i]!, folderId, ask, source, ask ? seen : undefined);
    ask = false;
    progress.moved += res.moved;
    progress.failed.push(...res.failed);
    progress.done.add(i);
  }
  return { moved: progress.moved, failed: progress.failed };
}

/** Put an item in its folder's custom order, right after another item of
 *  that folder (null = first). One order for everyone: Write on the folder
 *  (an Admin at the top level), else a 403 in the brain's words. */
export const placeTreeItem = (kind: TreeKind, id: string, after: string | null) =>
  apiSend<{ ok: true }>(`${BASE.owner}/${kind}/place`, 'POST', { id, after });

export const setTreeItemPinned = (id: string, pinned: boolean) =>
  apiSend<{ ok: true }>(`/api/tree/items/${id}/pin`, 'PUT', { pinned });

/** Count an open for Recent and Most used. Fire-and-forget: it must never
 *  delay or fail the open itself, and a private item has no counter. */
export function recordTreeItemOpened(
  kind: TreeKind,
  id: string,
  source: TreeSource = 'owner',
): Promise<void> {
  if (source !== 'owner') {
    recordOpened(treeScope(kind, source), id);
    return Promise.resolve();
  }
  return apiSend(`/api/tree/items/${id}/opened`, 'POST').then(
    () => undefined,
    () => undefined,
  );
}
