/**
 * A workspace's knowledge base, the third view of Pages (mantle
 * docs/knowledge-base.md): the shapes the brain answers, the addresses of its
 * screens, and how a section falls into place. No DOM, no fetch.
 *
 *  - GET /api/kb                              the workspaces with one
 *  - GET /api/kb?workspace=<id>               a front page
 *  - GET /api/kb?workspace=<id>&section=<id>  a section with its items
 *  - GET /api/kb?workspace=<id>&q=<words>     a search in it
 *  - PUT /api/kb                              change a layout (a Moderator)
 *
 * A shared workspace's is the same shape, read live from its own box with
 * the `kb_read` tool (lib/shared-boxes.ts).
 */

/** The items a section holds. */
export const KB_KINDS = ['page', 'file', 'present'] as const;
export type KbKind = (typeof KB_KINDS)[number];
export const isKbKind = (kind: string): kind is KbKind =>
  (KB_KINDS as readonly string[]).includes(kind);

/** The icons a section may have. */
export const KB_ICONS = [
  'checklist',
  'shield',
  'tool',
  'flag',
  'book',
  'lamp',
  'course',
  'form',
] as const;
export type KbIcon = (typeof KB_ICONS)[number];

/** The brain's own limits (it checks them too). */
export const KB_START_MAX = 5;
export const KB_SECTIONS_MAX = 40;
export const KB_PICKED_MAX = 100;

export type KbItem = {
  id: string;
  kind: KbKind;
  title: string;
  icon: string | null;
  mime: string | null;
  size: number | null;
  updatedAt: string;
  /** Only where a list shows it. */
  summary: string | null;
  /** The first section that shows it. */
  section: string | null;
};

export type KbSectionHead = {
  id: string;
  title: string;
  description: string;
  icon: KbIcon;
  /** A step of the work: in the row above the other sections. */
  step: boolean;
};

export type KbSectionSettings = KbSectionHead & {
  hidden: boolean;
  /** A folder of Pages, Files or Present; null: the picked `items`. */
  folder: string | null;
  items: string[];
};

export type KbSettings = {
  /** Off, only a Moderator sees it. */
  on: boolean;
  /** '' is the workspace's own name. */
  title: string;
  intro: string;
  start: string[];
  sections: KbSectionSettings[];
};

/** What an id of the layout names today; an id with no entry is gone. */
export type KbRef = { kind: KbKind | 'folder'; title: string; of?: KbKind };

export type KbSectionCard = KbSectionHead & { count: number; kinds: KbKind[]; top: KbItem[] };

export type KbHome = {
  workspace: { id: string; name: string };
  on: boolean;
  title: string;
  intro: string;
  moderator: boolean;
  start: KbItem[];
  sections: KbSectionCard[];
  changed: KbItem[];
  /** A Moderator's. */
  settings?: KbSettings;
  refs?: Record<string, KbRef>;
};

export type KbGroup = { name: string | null; items: KbItem[] };

export type KbSection = {
  workspace: { id: string; name: string };
  section: KbSectionHead;
  count: number;
  groups: KbGroup[];
};

export type KbEntry = {
  id: string;
  name: string;
  title: string;
  on: boolean;
  moderator: boolean;
};

/** The body of PUT /api/kb. A new section has no id yet. */
export type KbChange = Partial<Omit<KbSettings, 'sections'>> & {
  sections?: (Omit<KbSectionSettings, 'id'> & { id?: string })[];
};

// ── Addresses ───────────────────────────────────────────────────────────────

/** Pages with its folders, also where Pages opens on a knowledge base. */
export const PAGES_FOLDERS = '/pages?view=folders';

/** A place in a knowledge base. */
export type KbPlace = {
  section?: string | null;
  item?: { kind: KbKind; id: string } | null;
  q?: string;
  /** The layout editor. */
  edit?: boolean;
};

/** Where a place is, in a workspace's knowledge base:
 *  `/pages?kb=<workspace>&section=<id>&page=<id>`. */
export const kbHref = (workspace: string, place: KbPlace = {}): string =>
  `/pages?${kbParams(workspace, place)}`;

/** The same place on another screen: of a shared workspace, or on its box. */
export function kbParams(workspace: string, place: KbPlace = {}): URLSearchParams {
  const p = new URLSearchParams({ kb: workspace });
  if (place.edit) p.set('edit', '1');
  if (place.section) p.set('section', place.section);
  if (place.item) p.set(place.item.kind, place.item.id);
  if (place.q) p.set('q', place.q);
  return p;
}

/** The workspace and the place an address names; null: no knowledge base. */
export function kbPlaceOf(
  params: Pick<URLSearchParams, 'get'>,
): ({ workspace: string } & Required<KbPlace>) | null {
  const workspace = params.get('kb');
  if (!workspace) return null;
  const kind = KB_KINDS.find((k) => params.get(k));
  return {
    workspace,
    section: params.get('section'),
    item: kind ? { kind, id: params.get(kind)! } : null,
    q: params.get('q') ?? '',
    edit: params.get('edit') === '1',
  };
}

/** The item an address of the app opens, when a knowledge base can show it. */
export function kbItemAt(address: string): NonNullable<KbPlace['item']> | null {
  const [, screen, id, file] =
    /^\/(?:(pages|present)\/([0-9a-f-]{36})\/?(?:[?#]|$)|files\?file=([0-9a-f-]{36}))/i.exec(
      address,
    ) ?? [];
  if (file) return { kind: 'file', id: file };
  return id ? { kind: screen!.toLowerCase() === 'pages' ? 'page' : 'present', id } : null;
}

/** The knowledge base Pages opens on: that of the workspace in view, or with
 *  all of them in view the first. One that is off opens for nobody. */
export function kbToOpen(kbs: readonly KbEntry[], current: string | null): KbEntry | undefined {
  return kbs.find((k) => k.on && (current === null || k.id === current));
}

/** The one the "Knowledge base" button opens: also one a Moderator can still
 *  make. A private workspace's only while that workspace is in view. */
export function kbForButton(
  kbs: readonly KbEntry[],
  current: string | null,
  isPrivate: (workspace: string) => boolean,
): KbEntry | undefined {
  const others = kbs.filter((k) => !isPrivate(k.id));
  return (
    kbToOpen(kbs, current) ??
    kbs.find((k) => k.id === current) ??
    others.find((k) => k.on) ??
    others[0]
  );
}

// ── Another box's answer ────────────────────────────────────────────────────

/* Checked, since another box wrote it: an item this client cannot show is
 * left out, and an icon it does not know becomes the plain one. */

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
type Loose<T> = { [K in keyof T]?: unknown } | null | undefined;
const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const textOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const listOf = <T>(v: unknown, one: (v: never) => T | null): T[] =>
  Array.isArray(v) ? v.flatMap((x) => one(x as never) ?? []) : [];

function itemOf(v: Loose<KbItem>): KbItem | null {
  const kind = KB_KINDS.find((k) => k === v?.kind);
  if (!v || !kind || !UUID.test(text(v.id)) || Number.isNaN(Date.parse(text(v.updatedAt)))) {
    return null;
  }
  return {
    id: text(v.id),
    kind,
    title: text(v.title) || 'Untitled',
    icon: textOrNull(v.icon),
    mime: textOrNull(v.mime),
    size: typeof v.size === 'number' ? v.size : null,
    updatedAt: text(v.updatedAt),
    summary: textOrNull(v.summary),
    section: textOrNull(v.section),
  };
}

function headOf(v: Loose<KbSectionHead>): KbSectionHead | null {
  if (!v || !text(v.id)) return null;
  return {
    id: text(v.id),
    title: text(v.title) || 'Untitled',
    description: text(v.description),
    icon: KB_ICONS.find((i) => i === v.icon) ?? 'book',
    step: v.step === true,
  };
}

function cardOf(v: Loose<KbSectionCard>): KbSectionCard | null {
  const head = headOf(v);
  const top = listOf(v?.top, itemOf);
  // With nothing to open here (all of a newer kind), it is no section.
  if (!head || top.length === 0) return null;
  const count = typeof v?.count === 'number' ? v.count : top.length;
  return { ...head, count, kinds: [...new Set(top.map((i) => i.kind))], top };
}

const workspaceOf = (v: unknown): KbHome['workspace'] => {
  const w = v as Loose<KbHome['workspace']>;
  return { id: text(w?.id), name: text(w?.name) };
};

/** A front page; null when it is not one. Nobody lays it out from here. */
export function sharedKbHomeOf(answer: unknown): KbHome | null {
  const h = answer as Loose<KbHome>;
  if (!Array.isArray(h?.sections)) return null;
  return {
    workspace: workspaceOf(h.workspace),
    on: h.on === true,
    title: text(h.title),
    intro: text(h.intro),
    moderator: false,
    start: listOf(h.start, itemOf),
    sections: listOf(h.sections, cardOf),
    changed: listOf(h.changed, itemOf),
  };
}

/** One section; null when it is not one. */
export function sharedKbSectionOf(answer: unknown): KbSection | null {
  const s = answer as Loose<KbSection>;
  const section = headOf(s?.section as Loose<KbSectionHead>);
  if (!section) return null;
  const groups = listOf(s?.groups, (g: Loose<KbGroup>) => {
    const items = listOf(g?.items, itemOf);
    return items.length ? { name: textOrNull(g?.name), items } : null;
  });
  const listed = groups.reduce((n, g) => n + g.items.length, 0);
  return {
    workspace: workspaceOf(s?.workspace),
    section,
    count: typeof s?.count === 'number' ? s.count : listed,
    groups,
  };
}

/** What a search found; null when it is not that. */
export function sharedKbHitsOf(answer: unknown): KbItem[] | null {
  const hits = (answer as { hits?: unknown } | null | undefined)?.hits;
  return Array.isArray(hits) ? listOf(hits, itemOf) : null;
}

// ── Words ───────────────────────────────────────────────────────────────────

const PLURAL: Record<KbKind, [string, string]> = {
  page: ['page', 'pages'],
  file: ['file', 'files'],
  present: ['present', 'presents'],
};

/** "14 pages", "1 file"; of more than one kind, "9 items". */
export function countLabel(count: number, kinds: readonly KbKind[]): string {
  const words = kinds.length === 1 ? PLURAL[kinds[0]!] : ['item', 'items'];
  return `${count.toLocaleString('en')} ${words[count === 1 ? 0 : 1]}`;
}

const FILE_WORDS: readonly [RegExp, string][] = [
  [/^application\/pdf/, 'PDF'],
  [/^image\//, 'Picture'],
  [/^video\//, 'Video'],
  [/^audio\//, 'Sound'],
  [/spreadsheet|excel|csv/, 'Sheet'],
  [/word|opendocument\.text/, 'Document'],
  [/^text\//, 'Text'],
];

/** "Page", "Present", "PDF, 2.4 MB". */
export function kindLabel(
  item: Pick<KbItem, 'kind' | 'mime' | 'size'>,
  bytes: (n: number) => string,
): string {
  if (item.kind === 'page') return 'Page';
  if (item.kind === 'present') return 'Present';
  const word = FILE_WORDS.find(([re]) => re.test(item.mime ?? ''))?.[1] ?? 'File';
  return item.size === null ? word : `${word}, ${bytes(item.size)}`;
}

// ── How a section falls into place ──────────────────────────────────────────

/** Up to this many items, a section is one list with a summary each. */
export const KB_FEW = 7;
/** What a group shows before "Show all". */
export const KB_GROUP_SHOWN = 5;

export type KbChoice = { key: string; label: string; count: number };

/** The buttons over a section with many items: its folders, or with one
 *  folder the kinds in it; none where there is no choice. */
export function sectionChoices(groups: readonly KbGroup[]): KbChoice[] {
  const items = groups.flatMap((g) => g.items);
  if (items.length <= KB_FEW) return [];
  if (groups.length > 1) {
    return groups.map((g, i) => ({
      key: `group:${i}`,
      label: groupName(g),
      count: g.items.length,
    }));
  }
  const kinds = KB_KINDS.map((k) => ({
    key: `kind:${k}`,
    label: { page: 'Pages', file: 'Files', present: 'Presents' }[k],
    count: items.filter((i) => i.kind === k).length,
  })).filter((k) => k.count > 0);
  return kinds.length > 1 ? kinds : [];
}

/** The items of the section's own folder, beside named subfolders. */
export const groupName = (g: KbGroup) => g.name ?? 'General';

/** The groups with only what a choice and the filter's words leave. */
export function shownGroups(
  groups: readonly KbGroup[],
  choice: string | null,
  words: string,
): KbGroup[] {
  const want = words.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return groups
    .filter((_, i) => !choice?.startsWith('group:') || choice === `group:${i}`)
    .map((g) => ({
      name: g.name,
      items: g.items.filter(
        (i) =>
          (!choice?.startsWith('kind:') || choice === `kind:${i.kind}`) &&
          want.every((w) => i.title.toLowerCase().includes(w)),
      ),
    }))
    .filter((g) => g.items.length > 0);
}

/** The items before and after one, in the section's order. */
export function neighbours(groups: readonly KbGroup[], id: string) {
  const items = groups.flatMap((g) => g.items);
  const at = items.findIndex((i) => i.id === id);
  return at < 0
    ? { previous: null, next: null }
    : { previous: items[at - 1] ?? null, next: items[at + 1] ?? null };
}

// ── The layout editor ───────────────────────────────────────────────────────

/** A section as the editor holds it: `key` names it there (a new one has no
 *  id yet), and `holds` is the choice, also while no folder is picked. */
export type KbSectionForm = Omit<KbSectionSettings, 'id'> & {
  key: string;
  id?: string;
  holds: 'folder' | 'items';
};
export type KbForm = Omit<KbSettings, 'sections'> & { sections: KbSectionForm[] };

export const kbFormOf = (s: KbSettings): KbForm => ({
  ...s,
  sections: s.sections.map((x) => ({
    ...x,
    key: x.id,
    holds: x.folder || x.items.length === 0 ? 'folder' : 'items',
  })),
});

/** What is missing before a layout can be saved, and in which section. */
export function kbProblem(form: KbForm): { key: string; text: string } | null {
  for (const s of form.sections) {
    const title = s.title.trim();
    if (!title) return { key: s.key, text: 'Give this section a title.' };
    if (s.holds === 'folder' && !s.folder) {
      return { key: s.key, text: `Choose a folder for “${title}”.` };
    }
  }
  return null;
}

/** The whole layout, as the brain takes it. */
export const kbChangeOf = (form: KbForm): KbChange => ({
  ...form,
  sections: form.sections.map(({ key: _key, holds, ...s }) => ({
    ...s,
    folder: holds === 'folder' ? s.folder : null,
    items: holds === 'items' ? s.items : [],
  })),
});

/** A list with one entry a place up or down. */
export function moved<T>(list: readonly T[], from: number, by: -1 | 1): T[] {
  const next = [...list];
  const to = from + by;
  if (to < 0 || to >= next.length) return next;
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}
