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
 *  - /api/shared/:box/presents/:id/frame...   a canvas, run in a frame of this
 *                                             box (components/shared/shared-canvas.tsx)
 *  - POST /api/shared/:box/secrets/:id/reveal?ws=  a secret's value, for the
 *                                             person who asks (shared-secret.tsx)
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
  /** Its Recall maps an Admin user accepted for the agents here (the brain's
   *  docs/recall.md, "Maps another box shares"). Absent: this brain is from
   *  before shared maps. */
  maps?: { id: string }[];
  workspaces: { id: string; name: string }[];
};
export type SharedBoxesResponse = { boxes: SharedBox[] };

/** GET /api/shared/:box/:tool. */
export type SharedReadResponse<T> = { result: T };

/** A workspace the box shares, as its `workspaces_list` names it. */
export type SharedWorkspace = {
  id: string;
  name: string;
  description?: string | null;
  /** How many items of each kind it holds, a kind with none left out. Absent:
   *  the box runs a version that cannot say, nor list a workspace's folders. */
  items?: Record<string, number>;
  /** It has a Bulletin with a card to show (`withBulletins`). */
  bulletin?: boolean;
  /** Its knowledge base is on (`withKbs`): its Pages open on it. Absent
   *  while the box has not said. */
  kb?: boolean;
};

/** The workspaces in a box's `workspaces_list` answer; null when it is not
 *  one. Checked, since the menu is on every screen and another box wrote it. */
export function sharedWorkspacesOf(answer: unknown): SharedWorkspace[] | null {
  const list = (answer as { workspaces?: unknown } | null | undefined)?.workspaces;
  if (!Array.isArray(list)) return null;
  return list
    .filter((w): w is SharedWorkspace => typeof w?.id === 'string' && typeof w.name === 'string')
    .map(({ id, name, description, items }) => ({
      id,
      name,
      description,
      ...(items && typeof items === 'object' ? { items } : {}),
    }));
}

/** The workspaces, each with whether it has a Bulletin to show, from the
 *  box's `bulletin_read` list. No answer: a box without Bulletins. */
export function withBulletins(workspaces: SharedWorkspace[], answer: unknown): SharedWorkspace[] {
  const list = (answer as { workspaces?: unknown } | null | undefined)?.workspaces;
  if (!Array.isArray(list)) return workspaces;
  // An older box does not count the cards: its Bulletin shows.
  const shown = new Set(list.filter((b) => b?.on === true && b.cards !== 0).map((b) => b.id));
  return workspaces.map((w) => (shown.has(w.id) ? { ...w, bulletin: true } : w));
}

/** The workspaces, each with whether its knowledge base is on, from the box's
 *  `kb_read` list. No answer: a box from before the knowledge base. */
export function withKbs(workspaces: SharedWorkspace[], answer: unknown): SharedWorkspace[] {
  const list = (answer as { workspaces?: unknown } | null | undefined)?.workspaces;
  const on = new Set(
    (Array.isArray(list) ? list : []).filter((k) => k?.on === true).map((k) => k.id),
  );
  return workspaces.map((w) => ({ ...w, kb: on.has(w.id) }));
}

/** The reads a screen asks of a box (the brain refuses any other). */
export type SharedTool =
  | 'workspaces_list'
  | 'folder_list'
  | 'file_list'
  | 'file_get'
  | 'file_read'
  | 'page_get'
  | 'note_get'
  | 'app_list'
  | 'present_get'
  | 'table_get'
  | 'draw_get'
  | 'formula_get'
  | 'formula_evaluate'
  | 'task_list'
  | 'task_get'
  | 'event_get'
  | 'recall_open'
  | 'recall_go'
  | 'search'
  | 'bulletin_read'
  | 'kb_read'
  | 'tree_folder_items'
  | 'node_read';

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

/** A shared workspace's address, or that of one of its screens: `query` says
 *  the folder, the search and the open item. */
export function sharedHref(
  ref: SharedRef,
  screen?: SharedScreen,
  query: Partial<Record<string, string | null>> = {},
): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value) q.set(key, value);
  const at = `/shared/${ref.ws ? `${ref.box}.${ref.ws}` : ref.box}${screen ? `/${screen}` : ''}`;
  return q.size > 0 ? `${at}?${q.toString()}` : at;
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

/** A file on a shared task. It is in no folder of the workspace, so the task
 *  that holds it must be named. */
export const sharedTaskFilePath = (
  ref: SharedRef,
  taskId: string,
  fileId: string,
  part: FilePart,
  name?: string,
): string => `${sharedFilePath(ref, fileId, part, name)}&task=${encodeURIComponent(taskId)}`;

/** The API base of a shared canvas on this brain: its frame, and the ticket
 *  the frame opens with, which names the workspace. */
export const sharedCanvasBase = (ref: SharedRef, id: string): string =>
  `/api/shared/${ref.box}/presents/${encodeURIComponent(id)}`;

/** Where a person asks for the value of a shared secret. */
export const sharedRevealUrl = (ref: SharedRef, id: string): string =>
  `/api/shared/${ref.box}/secrets/${encodeURIComponent(id)}/reveal${ref.ws ? `?ws=${ref.ws}` : ''}`;

/** A shared secret without its value. */
export type SharedSecret = {
  title: string;
  description: string;
  kind: string | null;
  tags: string[];
  hasNote: boolean;
  fieldCount: number;
  updatedAt: string | null;
};

/** A shared secret in its box's `node_read` answer. Checked: another box
 *  wrote it. */
export function sharedSecretOf(node: unknown): SharedSecret {
  const { title, tags, data, updatedAt } = (node ?? {}) as Record<string, unknown>;
  const d = (data ?? {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  return {
    title: text(title),
    description: text(d.description),
    kind: text(d.kind) || null,
    tags: Array.isArray(tags) ? tags.filter((t) => typeof t === 'string') : [],
    hasNote: d.has_note === true,
    fieldCount: typeof d.field_count === 'number' ? d.field_count : 0,
    updatedAt: text(updatedAt) || null,
  };
}

/** The path `/api/files/files/<id>?raw=1` a page or a note stores for a
 *  picture of its own box, as the shared file's path here. Another path of
 *  that box has no route here: null. An address of the web stays. */
export function sharedAssetPath(ref: SharedRef, stored: string): string | null {
  const m = /^\/api\/files\/files\/([0-9a-f-]{36})(?:\?|$)/i.exec(stored);
  if (m) return sharedFilePath(ref, m[1]!, 'raw');
  return /^https?:\/\//i.test(stored) ? stored : null;
}

/** The kinds a shared workspace shows, a screen each, in the order of this
 *  box's own menu. */
export const SHARED_KINDS = [
  'files',
  'notes',
  'pages',
  'draw',
  'present',
  'tables',
  'formulas',
  'apps',
  'tasks',
  'events',
  'recall',
  'secrets',
] as const;
export type SharedKind = (typeof SHARED_KINDS)[number];

/** The front page, before the kinds (lib/bulletin.ts). */
export const BULLETIN = 'bulletin';
export type SharedScreen = SharedKind | typeof BULLETIN;

export const SHARED_SCREEN_NAMES: Record<SharedScreen, string> = {
  bulletin: 'Bulletin',
  files: 'Files',
  notes: 'Notes',
  pages: 'Pages',
  draw: 'Draw',
  present: 'Present',
  tables: 'Tables',
  formulas: 'Formulas',
  apps: 'Apps',
  tasks: 'Tasks',
  events: 'Events',
  recall: 'Recall',
  secrets: 'Secrets',
};

export function sharedScreenOf(value: string | null | undefined): SharedScreen | null {
  return value && Object.hasOwn(SHARED_SCREEN_NAMES, value) ? (value as SharedScreen) : null;
}

/** The screens a workspace has something to show on. A box that does not say
 *  what it holds shows every kind. A knowledge base is a view of Pages, also
 *  one of files alone. */
export function sharedScreens({ items, bulletin, kb }: SharedWorkspace): SharedScreen[] {
  const kinds = SHARED_KINDS.filter((k) => !items || (items[k] ?? 0) > 0 || (k === 'pages' && kb));
  return bulletin ? [BULLETIN, ...kinds] : kinds;
}

/** A box's address, with no slash at its end. */
export const boxBase = (box: Pick<SharedBox, 'url'>) => box.url.replace(/\/+$/, '');

/** An item's page on its own box; for the Bulletin, `id` is its workspace. */
export function itemOnBox(box: Pick<SharedBox, 'url'>, screen: SharedScreen, id?: string): string {
  const base = boxBase(box);
  if (id && screen === BULLETIN) return `${base}/bulletin?workspace=${id}`;
  if (!id) return `${base}/${screen}`;
  return screen === 'files' ? `${base}/files?file=${id}` : `${base}/${screen}/${id}`;
}

// ── The menu ────────────────────────────────────────────────────────────────

/** What one box answered: its workspaces, or that it did not answer. */
export type SharedBoxState = { box: SharedBox; workspaces: SharedWorkspace[] | null };

/** One shared workspace in the menu: its name, its box in small type under
 *  it, and the screens it has something on. */
export type SharedMenuGroup = {
  /** What the menu's code keys on (`isSharedGroup`), unique per workspace. */
  label: string;
  title: string;
  subtitle?: string;
  items: { name: string; href: string; screen: SharedScreen | null }[];
};

const GROUP = 'shared:';
export const isSharedGroup = (label: string): boolean => label.startsWith(GROUP);

/**
 * The menu's shared workspaces, by name, then by box. One with nothing to
 * show is left out. A box that did not answer keeps a heading of its own, so
 * it does not vanish without a word.
 */
export function sharedMenu(states: readonly SharedBoxState[]): SharedMenuGroup[] {
  const all = states.flatMap(({ box, workspaces }) =>
    (workspaces ?? []).map((w): SharedMenuGroup => {
      const at = { box: box.id, ws: w.id };
      return {
        label: `${GROUP}${at.box}.${at.ws}`,
        title: w.name,
        subtitle: box.name,
        items: sharedScreens(w).map((screen) => ({
          name: SHARED_SCREEN_NAMES[screen],
          href: sharedHref(at, screen),
          screen,
        })),
      };
    }),
  );
  const silent = states
    .filter((s) => s.workspaces === null)
    .map(({ box }): SharedMenuGroup => ({
      label: `${GROUP}${box.id}`,
      title: box.name,
      items: [{ name: 'No answer', href: sharedHref({ box: box.id, ws: null }), screen: null }],
    }));
  const byName = (a: SharedMenuGroup, b: SharedMenuGroup) =>
    a.title.localeCompare(b.title) || (a.subtitle ?? '').localeCompare(b.subtitle ?? '');
  return [...all.filter((g) => g.items.length > 0).sort(byName), ...silent.sort(byName)];
}

/** The nav with the shared workspaces after Workspace. */
export function withShared<G extends { label: string }>(
  groups: readonly G[],
  shared: readonly G[],
): G[] {
  const at = groups.findIndex((g) => g.label === 'Workspace');
  return [...groups.slice(0, at + 1), ...shared, ...groups.slice(at + 1)];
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
 * brain for its content (a page card, a folder index) becomes a link to it
 * there, since this brain has no such item. A drawing or a canvas is a link
 * to its shared screen here.
 */
export function sharedPageDoc(node: DocNode, box: Pick<SharedBox, 'url'>, at: SharedRef): DocNode {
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
    const here = (screen: SharedKind, item: unknown, fallback: string) =>
      typeof item === 'string' && item
        ? link(named(a.alt, fallback), sharedHref(at, screen, { item }))
        : null;
    const embed = here('draw', a.drawId, 'A drawing') ?? here('present', a.presentId, 'A canvas');
    if (embed) return embed;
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
    ...(node.content ? { content: node.content.map((c) => sharedPageDoc(c, box, at)) } : {}),
  };
}
