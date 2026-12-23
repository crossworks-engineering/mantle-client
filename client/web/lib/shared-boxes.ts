/**
 * The workspaces other boxes share with this login (mantle
 * docs/federation.md, "Shared workspaces"): the pure half of the Shared menu
 * and screens. No DOM, no fetch.
 *
 * A shared workspace is read live from its own box, through this brain:
 *
 *  - GET /api/shared                         the boxes the login's workspaces hold
 *  - GET /api/shared/:box/:tool?args=&ws=    one read of that box
 *  - GET /api/shared/:box/files/:id?...&ws=  a file's bytes, streamed
 *  - GET, POST /api/shared/:box/apps/:id      an app to adopt (lib/app-adopt.ts)
 *
 * Nothing of it is stored on this box, and every id in it is the other box's:
 * never send one to a route of this brain's own items.
 */

/** GET /api/shared: a linked box, and the workspaces here that hold it. */
export type SharedBox = {
  id: string;
  name: string;
  /** Its own address, to open an item there. */
  url: string;
  workspaces: { id: string; name: string }[];
};
export type SharedBoxesResponse = { boxes: SharedBox[] };

/** GET /api/shared/:box/:tool. */
export type SharedReadResponse<T> = { result: T };

/** A workspace the box shares, as its `workspaces_list` names it. */
export type SharedWorkspace = { id: string; name: string; description?: string | null };

/** The workspaces in a box's `workspaces_list` answer; null when it is not
 *  one. Checked, since the menu is on every screen and another box wrote it. */
export function sharedWorkspacesOf(answer: unknown): SharedWorkspace[] | null {
  const list = (answer as { workspaces?: unknown } | null | undefined)?.workspaces;
  if (!Array.isArray(list)) return null;
  return list.filter(
    (w): w is SharedWorkspace => typeof w?.id === 'string' && typeof w.name === 'string',
  );
}

/** The reads a screen asks of a box (the brain refuses any other). */
export type SharedTool =
  | 'workspaces_list'
  | 'folder_list'
  | 'file_list'
  | 'file_get'
  | 'file_read'
  | 'page_list'
  | 'page_get'
  | 'note_list'
  | 'note_get'
  | 'app_list'
  | 'search'
  | 'bulletin_read';

// ── Addresses ───────────────────────────────────────────────────────────────

/** A shared workspace on a screen: its box, and which of its workspaces.
 *  No workspace: the box itself, which did not say what it shares. */
export type SharedRef = { box: string; ws: string | null };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** The `[id]` segment of /shared/[id]: `<box>.<workspace>`. */
export function sharedRefOf(segment: string | undefined): SharedRef | null {
  const [box = '', ws, ...rest] = (segment ?? '').toLowerCase().split('.');
  if (!UUID.test(box) || rest.length > 0) return null;
  if (ws === undefined) return { box, ws: null };
  return UUID.test(ws) ? { box, ws } : null;
}

export function sharedHref(ref: SharedRef): string {
  return `/shared/${ref.ws ? `${ref.box}.${ref.ws}` : ref.box}`;
}

/** One read of a shared workspace. */
export function sharedReadUrl(
  ref: SharedRef,
  tool: SharedTool,
  args: Record<string, unknown> = {},
): string {
  const q = new URLSearchParams();
  if (Object.keys(args).length > 0) q.set('args', JSON.stringify(args));
  if (ref.ws) q.set('ws', ref.ws);
  const query = q.toString();
  return `/api/shared/${ref.box}/${tool}${query ? `?${query}` : ''}`;
}

/** `cover` and `preview` are an app's pictures, by the app's id. */
export type FilePart = 'raw' | 'thumb' | 'view' | 'cover' | 'preview';

/** A shared file's bytes on this brain (sign it with the asset token).
 *  `name`: what a download is called. */
export function sharedFilePath(
  ref: SharedRef,
  fileId: string,
  part: FilePart,
  name?: string,
): string {
  const q = new URLSearchParams({ [part]: '1' });
  if (ref.ws) q.set('ws', ref.ws);
  if (name) q.set('name', name);
  return `/api/shared/${ref.box}/files/${encodeURIComponent(fileId)}?${q.toString()}`;
}

/** The path `/api/files/files/<id>?raw=1` a page or a note stores for a
 *  picture of its own box, as the shared file's path here. Another path of
 *  that box has no route here: null. An address of the web stays. */
export function sharedAssetPath(ref: SharedRef, stored: string): string | null {
  const m = /^\/api\/files\/files\/([0-9a-f-]{36})(?:\?|$)/i.exec(stored);
  if (m) return sharedFilePath(ref, m[1]!, 'raw');
  return /^https?:\/\//i.test(stored) ? stored : null;
}

/** The kinds a shared workspace shows, one tab each. */
export const SHARED_TABS = ['files', 'pages', 'notes', 'apps'] as const;
export type SharedTab = (typeof SHARED_TABS)[number];

/** The front page, before the kinds, while the workspace has one to show
 *  (lib/bulletin.ts). */
export const BULLETIN_TAB = 'bulletin';
export type SharedScreen = SharedTab | typeof BULLETIN_TAB;

/** The tab an address names; without one, the front page when there is one. */
export function sharedTabOf(value: string | null, bulletin = false): SharedScreen {
  if (bulletin && (value === null || value === BULLETIN_TAB)) return BULLETIN_TAB;
  return SHARED_TABS.find((t) => t === value) ?? 'files';
}

/** A box's address, with no slash at its end. */
export const boxBase = (box: Pick<SharedBox, 'url'>) => box.url.replace(/\/+$/, '');

/** An item's page on its own box; for the Bulletin, `id` is its workspace. */
export function itemOnBox(box: Pick<SharedBox, 'url'>, tab: SharedScreen, id?: string): string {
  const base = boxBase(box);
  if (id && tab === BULLETIN_TAB) return `${base}/bulletin?workspace=${id}`;
  if (!id) return `${base}/${tab}`;
  return tab === 'files' ? `${base}/files?file=${id}` : `${base}/${tab}/${id}`;
}

// ── The menu ────────────────────────────────────────────────────────────────

/** What one box answered: its workspaces, or that it did not answer. */
export type SharedBoxState = { box: SharedBox; workspaces: SharedWorkspace[] | null };

/** The rows of the Shared menu header, one per shared workspace, by name. A
 *  name two boxes use carries the box too. A box that did not answer keeps
 *  one row of its own, so it does not vanish without a word. */
export function sharedMenu(states: readonly SharedBoxState[]): { name: string; href: string }[] {
  const all = states.flatMap(({ box, workspaces }) =>
    (workspaces ?? []).map((w) => ({ box, w, key: w.name.trim().toLowerCase() })),
  );
  const uses = new Map<string, number>();
  for (const { key } of all) uses.set(key, (uses.get(key) ?? 0) + 1);
  const rows = all.map(({ box, w, key }) => ({
    name: (uses.get(key) ?? 0) > 1 ? `${w.name} (${box.name})` : w.name,
    href: sharedHref({ box: box.id, ws: w.id }),
  }));
  const silent = states
    .filter((s) => s.workspaces === null)
    .map(({ box }) => ({
      name: `${box.name} (no answer)`,
      href: sharedHref({ box: box.id, ws: null }),
    }));
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  return [...rows.sort(byName), ...silent.sort(byName)];
}

/** The nav with the Shared group after Workspace; unchanged with no rows. */
export function withShared<G extends { label: string }>(
  groups: readonly G[],
  shared: G | null,
): G[] {
  if (!shared) return [...groups];
  const at = groups.findIndex((g) => g.label === 'Workspace');
  return [...groups.slice(0, at + 1), shared, ...groups.slice(at + 1)];
}

// ── Folders ─────────────────────────────────────────────────────────────────

type SharedFolder = { id: string; path: string; childFolderCount: number };

/** A folder as the screen walks it: `path` is made of folder ids under
 *  `files`, `source` is its path on the box. */
export type WalkFolder<F extends SharedFolder> = F & { source: string };

/**
 * The folders of a share as one tree. A workspace may hold a folder and not
 * the folders above it: such a folder hangs under the nearest folder above
 * it that is shared, else at the top, so none is out of reach. Paths are
 * made of ids, since two lifted folders may share a name.
 */
export function folderWalk<F extends SharedFolder>(folders: readonly F[]): WalkFolder<F>[] {
  const real = folders.filter((f) => f.path.includes('.'));
  const byPath = new Map(real.map((f) => [f.path, f]));
  const parentOf = (path: string): F | undefined => {
    for (let at = path.lastIndexOf('.'); at > 0; at = path.lastIndexOf('.', at - 1)) {
      const found = byPath.get(path.slice(0, at));
      if (found) return found;
    }
    return undefined;
  };
  const children = new Map<string, number>();
  const paths = new Map<string, string>();
  // Shortest first: a parent's path is made before its children's.
  for (const f of [...real].sort((a, b) => a.path.length - b.path.length)) {
    const parent = parentOf(f.path);
    if (parent) children.set(parent.id, (children.get(parent.id) ?? 0) + 1);
    paths.set(f.id, `${parent ? paths.get(parent.id) : 'files'}.${f.id}`);
  }
  return real.map((f) => ({
    ...f,
    source: f.path,
    path: paths.get(f.id)!,
    childFolderCount: children.get(f.id) ?? 0,
  }));
}

/** The folders from the top to `id`, `id` last; [] for an unknown one. */
export function folderTrail<F extends SharedFolder>(walk: readonly F[], id: string | null): F[] {
  const at = id ? walk.find((f) => f.id === id) : undefined;
  if (!at) return [];
  return at.path
    .split('.')
    .slice(1)
    .flatMap((seg) => walk.find((f) => f.id === seg) ?? []);
}

/** Of a list of files (each at the `path` of its folder), the ones in no
 *  shared folder: a file can be shared on its own. */
export function looseFiles<T extends { path: string }>(
  files: readonly T[],
  folders: readonly { source: string }[],
): T[] {
  const held = new Set(folders.map((f) => f.source));
  return files.filter((f) => !held.has(f.path));
}

// ── Pages ───────────────────────────────────────────────────────────────────

/** A page's document node, as TipTap stores it. */
export type DocNode = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: DocNode[];
};

const link = (text: string, href: string): DocNode => ({
  type: 'paragraph',
  content: [{ type: 'text', text, marks: [{ type: 'link', attrs: { href, target: '_blank' } }] }],
});

/**
 * A shared page's document for this box's reader. What it points at is the
 * other box's: a link into that box opens there, and a block that asks a
 * brain for its content (a page card, a folder index, a drawing, a canvas)
 * becomes a link to it there, since this brain has no such item.
 */
export function sharedPageDoc(node: DocNode, box: Pick<SharedBox, 'url'>): DocNode {
  const base = boxBase(box);
  const id = (v: unknown) => (typeof v === 'string' && v ? encodeURIComponent(v) : null);
  const named = (v: unknown, fallback: string) =>
    typeof v === 'string' && v.trim() ? v.trim() : fallback;
  const a = node.attrs ?? {};
  if (node.type === 'childPage') {
    const page = id(a.pageId);
    return link(named(a.title, 'Untitled page'), page ? `${base}/pages/${page}` : `${base}/pages`);
  }
  if (node.type === 'folderIndex') return link('A list of pages', `${base}/pages`);
  if (node.type === 'image') {
    const draw = id(a.drawId);
    if (draw) return link(named(a.alt, 'A drawing'), `${base}/draw/${draw}`);
    const present = id(a.presentId);
    if (present) return link(named(a.alt, 'A canvas'), `${base}/present/${present}`);
  }
  return {
    ...node,
    ...(node.marks
      ? {
          marks: node.marks.map((m) => {
            const href = m.type === 'link' ? m.attrs?.href : undefined;
            return typeof href === 'string' && /^\/(?!\/)/.test(href)
              ? { ...m, attrs: { ...m.attrs, href: base + href, target: '_blank' } }
              : m;
          }),
        }
      : {}),
    ...(node.content ? { content: node.content.map((c) => sharedPageDoc(c, box)) } : {}),
  };
}
