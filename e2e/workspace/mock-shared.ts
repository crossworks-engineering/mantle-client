/**
 * The workspaces other boxes share (brain docs/federation.md, "Shared
 * workspaces"), made up: GET /api/shared and the reads of a box behind it.
 * Each read answers in the shape of the box's own tool.
 */
import {
  SHARED_SECRET,
  workAnswer,
  workItems,
  workPicture,
  type WorkKind,
} from './mock-shared-work';

type Kind = 'files' | 'notes' | 'pages' | 'present' | 'apps' | WorkKind;
export type Folder = {
  id: string;
  slug: string;
  name: string;
  kind: Kind;
  color?: string;
  icon?: string;
};
export type Item = {
  id: string;
  title: string;
  folder?: string;
  tags?: string[];
  updatedAt: string;
  text?: string;
  icon?: string;
  color?: string;
  /** A present's own document. */
  source?: string;
  /** A page's: another page it links to. */
  link?: string;
  /** The date a task or an event row carries. */
  meta?: { due?: string; start?: string; done?: boolean };
};
type Workspace = {
  id: string;
  name: string;
  folders: Folder[];
  items: Partial<Record<Kind | 'contacts', Item[]>>;
  /** What its apps show before someone installs one, by app. */
  appPages?: Record<
    string,
    {
      guide?: { id: string; kind: 'page' | 'present'; title: string };
      /** It has a header picture. */
      cover?: boolean;
      /** Its box lets this one read its data. */
      data?: boolean;
    }
  >;
  /** Its knowledge base: sections, each a folder's items or picked ones. */
  kb?: {
    title: string;
    sections: { id: string; title: string; folder?: string; items?: string[] }[];
  };
  cards?: { id: string; kind: 'page' | 'note' | 'file'; title: string; summary: string }[];
};
export type MockSharedBox = {
  id: string;
  name: string;
  /** The Recall maps accepted for the agents here. */
  maps?: { id: string }[];
  workspaces: Workspace[];
  /** Reveals its box answered: which secret. Never a value. */
  reveals?: string[];
  /** An Admin user there turned reveals off after the menu was read. */
  sealed?: boolean;
  /** Whether this box lets it reveal the secrets here (Settings > Peers). */
  revealSecrets?: boolean;
  /** `old`: from before `contents` and `tree_folder_items`. `silent`: down. */
  state?: 'old' | 'silent';
};

let n = 0;
/** A made-up id, the same on every run. */
const id = () => `70000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const day = (d: number) => `2026-12-${String(d).padStart(2, '0')}T09:00:00.000Z`;
const folder = (kind: Kind, name: string, color?: string, icon?: string): Folder => ({
  id: id(),
  slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  name,
  kind,
  color,
  icon,
});

export function newMockShared(): MockSharedBox[] {
  const appF = [folder('apps', 'Inspection', 'teal'), folder('apps', 'Planning', 'amber')];
  const manuals = folder('files', 'Manuals', 'blue');
  const drawings = folder('files', 'Drawings', 'violet');
  const guides = folder('pages', 'Guides', 'green');
  const rules = folder('pages', 'Site rules', 'red');
  const talks = folder('notes', 'Toolbox talks', 'amber');
  const lessons = folder('present', 'Lessons', 'teal');
  const start = id();
  const pumps = folder('tables', 'Pumps', 'blue');
  const boxes: MockSharedBox[] = [
    {
      id: '60000000-0000-4000-8000-000000000001',
      name: 'Library box',
      workspaces: [
        {
          id: '61000000-0000-4000-8000-000000000001',
          name: 'App Library',
          folders: [...appF, manuals],
          items: {
            apps: [
              {
                id: id(),
                title: 'Pipe wall check',
                folder: appF[0]!.id,
                tags: ['inspection', 'thickness'],
                updatedAt: day(20),
                text: 'Enter the readings and see which points are below the limit.',
                icon: 'lucide:gauge',
                color: 'teal',
              },
              {
                id: id(),
                title: 'Valve register',
                folder: appF[0]!.id,
                tags: ['inspection'],
                updatedAt: day(18),
                text: 'Every valve, its type and when it was last tested.',
                icon: 'lucide:list-checks',
                color: 'blue',
              },
              {
                id: id(),
                title: 'Shift handover',
                folder: appF[1]!.id,
                tags: ['planning'],
                updatedAt: day(22),
                text: 'What the next shift needs to know, in one page.',
                icon: 'lucide:repeat',
                color: 'amber',
              },
              {
                id: id(),
                title: 'Permit tracker',
                folder: appF[1]!.id,
                tags: ['planning', 'safety'],
                updatedAt: day(12),
                text: 'Open permits, who holds them and when they end.',
                icon: 'lucide:clipboard-check',
                color: 'violet',
              },
            ],
            files: [
              { id: id(), title: 'App guide.pdf', folder: manuals.id, updatedAt: day(10) },
              { id: id(), title: 'Checklist.xlsx', folder: manuals.id, updatedAt: day(21) },
            ],
          },
        },
        {
          id: '61000000-0000-4000-8000-000000000002',
          name: 'Contacts only',
          folders: [],
          items: { contacts: [{ id: id(), title: 'Ada', updatedAt: day(1) }] },
        },
        {
          id: '61000000-0000-4000-8000-000000000003',
          name: 'Plant work',
          folders: [pumps],
          items: workItems(pumps.id),
        },
      ],
    },
    {
      id: '60000000-0000-4000-8000-000000000002',
      name: 'Training box',
      workspaces: [
        {
          id: '62000000-0000-4000-8000-000000000001',
          name: 'Safety',
          folders: [guides, rules, talks, lessons, manuals, drawings].map((f) =>
            f === manuals ? { ...f, id: id(), name: 'Procedures', slug: 'procedures' } : f,
          ),
          items: {
            pages: [
              {
                id: start,
                title: 'Start here',
                tags: ['safety'],
                updatedAt: day(23),
                icon: '📘',
                text: 'Read this first. It says where the rules are and who to ask.',
              },
              {
                id: id(),
                title: 'Work at height',
                folder: guides.id,
                tags: ['safety', 'training'],
                updatedAt: day(15),
                text: 'Use a harness above two metres. Check it before each use.',
              },
              {
                id: id(),
                title: 'Confined spaces',
                folder: guides.id,
                tags: ['training'],
                updatedAt: day(21),
                text: 'Test the air first. One person stays outside.',
              },
              {
                id: id(),
                title: 'Hot work',
                folder: rules.id,
                tags: ['safety'],
                updatedAt: day(8),
                text: 'A permit is needed for each job.',
              },
            ],
            notes: [
              {
                id: id(),
                title: 'Ladders',
                folder: talks.id,
                updatedAt: day(19),
                text: '## Ladders\n\nThree points of contact, **always**.',
              },
              { id: id(), title: 'Weather stops', updatedAt: day(11), text: 'Stop at 40 km/h.' },
            ],
            present: [
              {
                id: id(),
                title: 'Lock out in four steps',
                folder: lessons.id,
                tags: ['training'],
                updatedAt: day(22),
                text: 'A short lesson for new people on site.',
              },
              { id: id(), title: 'Site induction', folder: lessons.id, updatedAt: day(14) },
              { id: id(), title: 'Emergency routes', updatedAt: day(6) },
            ],
          },
          cards: [
            {
              id: start,
              kind: 'page',
              title: 'New safety guide',
              summary: 'The guide has a new part on work at height.',
            },
          ],
        },
      ],
    },
  ];
  // The Safety files sit in its own folders.
  const safety = boxes[1]!.workspaces[0]!;
  const at = (name: string) => safety.folders.find((f) => f.name === name)!.id;
  safety.items.files = [
    { id: id(), title: 'Lock out procedure.pdf', folder: at('Procedures'), updatedAt: day(20) },
    { id: id(), title: 'Alarm test.docx', folder: at('Procedures'), updatedAt: day(9) },
    { id: id(), title: 'Pump house.png', folder: at('Drawings'), updatedAt: day(17) },
    { id: id(), title: 'Site map.png', folder: at('Drawings'), updatedAt: day(4) },
  ];
  return boxes;
}

type Answer = { status: number; body: unknown };
const ok = (result: unknown): Answer => ({ status: 200, body: { result } });
const failed = (error: string): Answer => ({ status: 502, body: { error, code: 'upstream' } });

/** The answer, or null for a path that is not a shared one. */
export function sharedAnswer(
  boxes: MockSharedBox[],
  path: string,
  query: URLSearchParams,
): Answer | null {
  if (path === '/api/shared') {
    return {
      status: 200,
      body: {
        boxes: boxes.map((b) => ({
          id: b.id,
          name: b.name,
          url: `https://${b.name.toLowerCase().replace(/\s+/g, '-')}.example.invalid`,
          maps: b.maps ?? [],
          workspaces: [{ id: 'w', name: 'Team' }],
        })),
      },
    };
  }
  const secret = /^\/api\/shared\/([^/]+)\/secrets\/([^/]+)\/reveal$/.exec(path);
  if (secret) {
    const box = boxes.find((b) => b.id === secret[1]);
    if (!box || secret[2] !== SHARED_SECRET.id) {
      return { status: 404, body: { error: 'not found', code: 'not_found' } };
    }
    if (box.sealed) {
      const error = 'An Admin user of that box must first let this box reveal secrets.';
      return { status: 403, body: { error, code: 'forbidden' } };
    }
    (box.reveals ??= []).push(secret[2]);
    return { status: 200, body: { payload: SHARED_SECRET.payload } };
  }
  const m = /^\/api\/shared\/([^/]+)\/(\w+)$/.exec(path);
  if (!m) return null;
  const box = boxes.find((b) => b.id === m[1]);
  if (!box) return { status: 404, body: { error: 'not found', code: 'not_found' } };
  if (box.state === 'silent') return failed('The linked box did not answer.');
  const args = JSON.parse(query.get('args') ?? '{}') as Record<string, unknown>;
  const held = box.workspaces.filter((w) => !query.get('ws') || w.id === query.get('ws'));
  const itemsOf = (kind: string) => held.flatMap((w) => w.items[kind as Kind] ?? []);
  const folders = held.flatMap((w) => w.folders);
  switch (m[2]) {
    case 'workspaces_list':
      if (args.contents && box.state === 'old') return failed('unknown argument: contents');
      return ok({
        workspaces: held.map((w) => ({
          id: w.id,
          name: w.name,
          ...(args.contents
            ? {
                items: Object.fromEntries(
                  Object.entries(w.items).flatMap(([k, v]) => (v?.length ? [[k, v.length]] : [])),
                ),
              }
            : {}),
        })),
      });
    case 'bulletin_read': {
      if (!args.workspace) {
        return ok({
          workspaces: held.map((w) => ({
            id: w.id,
            name: w.name,
            on: !!w.cards,
            cards: w.cards?.length ?? 0,
          })),
        });
      }
      const w = held.find((x) => x.id === args.workspace)!;
      return ok({
        workspace: { id: w.id, name: w.name },
        title: `${w.name} news`,
        intro: 'What is new this month.',
        cards: (w.cards ?? []).map((c) => ({
          ...c,
          label: 'Update',
          pinned: false,
          draft: false,
          at: day(23),
          cover: null,
          mime: null,
        })),
      });
    }
    case 'kb_read': {
      if (box.state === 'old') return failed('unknown tool: kb_read');
      const w = held.find((x) => x.id === args.workspace);
      if (!w) {
        return ok({
          workspaces: held.filter((x) => x.kb).map((x) => ({ id: x.id, name: x.name, on: true })),
        });
      }
      return kbAnswer(w, args);
    }
    case 'tree_folder_items':
      return box.state === 'old'
        ? failed('unknown tool: tree_folder_items')
        : ok(treeAnswer(args, folders, itemsOf(String(args.kind))));
    case 'folder_list':
      return ok([
        folderRow({ id: 'root', slug: 'files', name: 'Files', kind: 'files' }, 'files', 0),
        ...folders
          .filter((f) => f.kind === 'files')
          .map((f) => folderRow(f, `files.${f.slug}`, childrenOf(itemsOf('files'), f.id).length)),
      ]);
    case 'file_list': {
      const at = folders.find((f) => `files.${f.slug}` === args.parent_path);
      const files = childrenOf(itemsOf('files'), at?.id).map((f) =>
        fileRow(f, String(args.parent_path)),
      );
      return ok(args.limit ? { files, nextCursor: null } : files);
    }
    case 'file_get': {
      const f = itemsOf('files').find((x) => x.id === args.file_id);
      const at = folders.find((x) => x.id === f?.folder);
      return f ? ok(fileRow(f, `files.${at?.slug}`)) : failed('file not found');
    }
    case 'page_get': {
      const p = itemsOf('pages').find((x) => x.id === args.id);
      return p ? ok({ ...p, icon: p.icon ?? null, summary: null, createdAt: day(1), doc: pageDoc(p) }) : failed('page not found'); // prettier-ignore
    }
    case 'note_get': {
      const v = itemsOf('notes').find((x) => x.id === args.id);
      return v ? ok({ ...v, tags: v.tags ?? [], summary: null, createdAt: day(1), content: v.text ?? '' }) : failed('note not found'); // prettier-ignore
    }
    case 'present_get': {
      const c = itemsOf('present').find((x) => x.id === args.id);
      if (!c) return failed('canvas not found');
      return ok({
        id: c.id,
        title: c.title,
        description: c.text ?? null,
        summary: null,
        tags: c.tags ?? [],
        size: 'fill',
        libs: [],
        rev: 3,
        updated_at: c.updatedAt,
        ...(args.source ? { source: canvasSource(c.title) } : {}),
      });
    }
    case 'app_list':
      return ok(
        itemsOf('apps').map((a) => ({
          id: a.id,
          name: a.title,
          description: a.text ?? null,
          icon: a.icon ?? null,
          color: a.color ?? null,
          tags: a.tags ?? [],
          folder: folders.find((f) => f.id === a.folder)?.name ?? null,
          hasBuild: true,
          updatedAt: a.updatedAt,
          coverAt: held.some((w) => w.appPages?.[a.id]?.cover) ? day(20) : null,
        })),
      );
    case 'search': {
      const type = String(args.type);
      const kind = ['present', 'draw'].includes(type) ? type : `${type}s`;
      const q = String(args.q ?? '').toLowerCase();
      return ok(
        itemsOf(kind)
          .filter((i) => `${i.title} ${i.text ?? ''}`.toLowerCase().includes(q))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .map((i) => ({
            id: i.id,
            title: i.title,
            summary: i.text ?? null,
            updatedAt: i.updatedAt,
            path: `${kind}.${folders.find((f) => f.id === i.folder)?.slug ?? ''}`,
          })),
      );
    }
  }
  const work = workAnswer(String(m[2]), args, itemsOf);
  if (work !== null) return typeof work === 'string' ? failed(work) : ok(work);
  return failed(`not mocked: ${m[2]}`);
}

/** The linked boxes on Settings > Peers. */
export const sharedPeers = (boxes: MockSharedBox[], actsAsLoginId: string) =>
  boxes.map((b) => ({
    id: b.id,
    displayName: b.name,
    baseUrl: `https://${b.name.toLowerCase().replace(/\s+/g, '-')}.example.invalid`,
    status: 'active',
    enabled: true,
    hasOutboundToken: true,
    lastContactedAt: day(27),
    lastSeenAt: day(27),
    createdAt: day(1),
    updatedAt: day(1),
    actsAsLoginId,
    writeEnabled: false,
    allowedRiskyTools: [],
    revealSecrets: b.revealSecrets ?? false,
  }));

/** PATCH /api/peers/:id with `recallMap` (an Admin user's choice for the
 *  agents here) or `revealSecrets`. Null for any other call. */
export function sharedPeerChange(
  boxes: MockSharedBox[],
  method: string,
  path: string,
  body: unknown,
): Answer | null {
  const box = boxes.find((b) => method === 'PATCH' && path === `/api/peers/${b.id}`);
  const { recallMap: map, revealSecrets } = (body ?? {}) as {
    recallMap?: { id: string; accept: boolean };
    revealSecrets?: boolean;
  };
  if (box && revealSecrets !== undefined) {
    box.revealSecrets = revealSecrets;
    return { status: 200, body: { ok: true } };
  }
  if (!box || !map) return null;
  box.maps = (box.maps ?? []).filter((m) => m.id !== map.id);
  if (map.accept) box.maps.push({ id: map.id });
  return { status: 200, body: { ok: true } };
}

/** The bytes of a shared picture: a drawing of its name. Null for any other
 *  path or file. */
export function sharedPicture(
  boxes: MockSharedBox[],
  path: string,
  task: string | null,
): string | null {
  const m = /^\/api\/shared\/[^/]+\/files\/([^/]+)/.exec(path);
  const file = boxes
    .flatMap((b) => b.workspaces.flatMap((w) => w.items.files ?? []))
    .find((f) => f.id === m?.[1] && f.title.endsWith('.png'));
  const title = file?.title ?? workPicture(m?.[1], task);
  if (!title) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
<rect width="640" height="400" fill="#eef4fb"/>
<path d="M80 300h200V120h160v180h120M280 210h160" fill="none" stroke="#2563a8" stroke-width="8"/>
<circle cx="360" cy="210" r="34" fill="#fff" stroke="#2563a8" stroke-width="8"/>
<text x="80" y="360" font-family="sans-serif" font-size="28" fill="#1d3a5f">${title}</text>
</svg>`;
}

/** The box's `kb_read` of one workspace. */
function kbAnswer(w: Workspace, args: Record<string, unknown>): Answer {
  const kinds = { pages: 'page', files: 'file', present: 'present' } as const;
  const all = (['pages', 'files', 'present'] as const).flatMap((k) =>
    (w.items[k] ?? []).map((i) => ({ ...i, kind: kinds[k] })),
  );
  const sections = (w.kb?.sections ?? []).map((s) => ({
    ...s,
    description: '',
    icon: 'shield',
    step: true,
    items: all
      .filter((i) => (s.folder ? i.folder === s.folder : s.items?.includes(i.id)))
      .map((i) => ({
        id: i.id,
        kind: i.kind,
        title: i.title,
        icon: null,
        mime: i.kind === 'file' ? fileRow(i, '').mimeType : null,
        size: null,
        updatedAt: i.updatedAt,
        summary: i.text ?? null,
        section: s.id,
      })),
  }));
  const workspace = { id: w.id, name: w.name };
  const found = sections.flatMap((s) => s.items);
  if (args.section) {
    const s = sections.find((x) => x.id === args.section);
    if (!s) return failed('No such section');
    return ok({
      workspace,
      section: s,
      count: s.items.length,
      groups: [{ name: null, items: s.items }],
    });
  }
  if (args.q) {
    const q = String(args.q).toLowerCase();
    return ok({
      workspace,
      hits: found.filter((i) => `${i.title} ${i.summary}`.toLowerCase().includes(q)),
    });
  }
  return ok({
    workspace,
    on: true,
    title: w.kb?.title ?? '',
    intro: '',
    moderator: false,
    start: found.slice(0, 1),
    sections: sections.map((s) => ({
      ...s,
      count: s.items.length,
      kinds: [...new Set(s.items.map((i) => i.kind))],
      top: s.items.slice(0, 3),
    })),
    changed: found.slice(0, 2),
  });
}

const canvasSource = (title: string) => `<!doctype html>
<html><head><title>${title}</title><style>
  body { margin: 0; height: 100vh; display: grid; align-content: center; gap: 28px; padding: 0 7vw;
    box-sizing: border-box; background: #10324a; color: #fff; font-family: sans-serif }
  h1 { font-size: 44px; margin: 0 } p { margin: 0; font-size: 20px; opacity: 0.8 }
  ol { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; padding: 0; margin: 0 }
  li { list-style: none; background: #1c4a69; border-radius: 12px; padding: 20px; font-size: 20px }
  b { display: block; font-size: 34px; color: #ffc65c; margin-bottom: 8px }
</style></head><body>
<h1>${title}</h1><p>For every job on a pump, a valve or a motor.</p>
<ol><li><b>1</b>Tell the people in the area</li><li><b>2</b>Stop the machine</li>
<li><b>3</b>Close it and put on your lock</li><li><b>4</b>Try to start it</li></ol>
</body></html>`;

/** A one-page document that keeps its layout, takes the width it gets and
 *  scrolls inside its own frame. */
export const tallCanvas = `<!doctype html>
<html><head><title>One page</title><style>
  html, body { margin: 0; height: 100%; overflow: hidden; font-family: sans-serif }
  .scroller { position: fixed; inset: 0; overflow-y: scroll }
  .page { width: 1240px; height: 1754px; box-sizing: border-box; padding: 56px 64px;
    display: flex; flex-direction: column; justify-content: space-between; font-size: 24px }
</style></head><body><div class="scroller"><div class="page">
<h1>One page about this app</h1><p>The middle of the page.</p><p>The last line of the page.</p>
</div></div><script>
  const box = document.querySelector('.scroller'), page = document.querySelector('.page');
  const fit = () => { page.style.zoom = box.clientWidth / 1240 };
  fit();
  addEventListener('resize', fit);
</script></body></html>`;

/** What the brain answers for a shared canvas's frame ticket and frame: the
 *  frame proves itself with the ticket's nonce, as the real one does. Null
 *  for any other path. */
export function sharedCanvasFrame(
  boxes: MockSharedBox[],
  method: string,
  path: string,
  query: URLSearchParams,
): { ticket: string; nonce: string; rev: number; assets: string[] } | string | null {
  const m = /^\/api\/shared\/([^/]+)\/presents\/([^/]+)\/(frame-ticket|frame)$/.exec(path);
  const canvas = boxes
    .find((b) => b.id === m?.[1])
    ?.workspaces.flatMap((w) => (w.items.present ?? []).map((c) => ({ ...c, ws: w.id })))
    .find((c) => c.id === m?.[2]);
  if (!m || !canvas) return null;
  if (m[3] === 'frame-ticket') {
    if (method !== 'POST' || query.get('ws') !== canvas.ws) return null;
    return { ticket: `t-${canvas.id}`, nonce: `n-${canvas.id}`, rev: 3, assets: [] };
  }
  if (query.get('t') !== `t-${canvas.id}`) return null;
  const ready = `addEventListener('load',()=>parent.postMessage({v:1,kind:'ready',n:'n-${canvas.id}'},'*'))`;
  // How tall it is, as the brain's frame document answers it.
  const height = `addEventListener('message',(e)=>{if(e.source===parent&&e.data?.kind==='height')parent.postMessage({v:1,kind:'height.res',height:document.querySelector('.scroller .page')?.getBoundingClientRect().height??0},'*')})`;
  return `<!doctype html><script>${ready};${height}</script>${canvas.source ?? canvasSource(canvas.title)}`;
}

/** What the brain answers for a shared app before it is installed: what it
 *  is, and a run of it (ticket, frame, rows). Null for any other path. */
export function sharedAppAnswer(
  boxes: MockSharedBox[],
  method: string,
  path: string,
  query: URLSearchParams,
): object | string | null {
  const m =
    /^\/api\/shared\/([^/]+)\/(?:apps\/([^/]+?)(?:\/(frame-ticket|frame|db-broker))?|files\/([^/]+))$/.exec(
      path,
    );
  const id = m?.[2] ?? m?.[4];
  const w = boxes.find((b) => b.id === m?.[1])?.workspaces.find((x) => find(x, id));
  const app = w && find(w, id);
  if (!m || !w || !app) return null;
  const page = w.appPages?.[app.id];
  if (m[4]) return page?.cover ? APP_FACE.replace('$', app.title) : null;
  if (m[3] === 'frame') {
    if (query.get('t') !== `t-${app.id}`) return null;
    return `<!doctype html><style>body{margin:0;font:16px sans-serif;background:#f3f7fa;color:#173247}
h1{background:#173247;color:#fff;margin:0;padding:24px 32px;font-size:24px}p{margin:0;padding:18px 32px;border-bottom:1px solid #d5e0e8}</style>
<h1>${app.title}</h1><p id="rows">Reading</p><p id="tool">Reading</p><script>
const say=(m)=>parent.postMessage({v:1,...m},'*');
addEventListener('message',(e)=>{const m=e.data;
if(m.id===1)rows.textContent=m.ok?'Point A7: '+m.output[0].v+' mm':m.error;
if(m.id===2)tool.textContent=m.ok?'':m.error});
say({kind:'ready'});say({id:1,kind:'db.query',sql:'select v from readings',params:[]});
say({id:2,kind:'tool.call',slug:'page_get',input:{}});</script>`;
  }
  if (m[3] === 'db-broker') return { ok: true, output: [{ v: 7.4 }] };
  if (query.get('from') !== w.id) return null;
  if (m[3] === 'frame-ticket') {
    return method === 'POST'
      ? { ticket: `t-${app.id}`, data: page?.data ? 'source' : 'empty' }
      : null;
  }
  return {
    id: app.id,
    title: app.title,
    description: app.text ?? null,
    icon: app.icon ?? null,
    color: app.color ?? null,
    tags: app.tags ?? [],
    coverAt: page?.cover ? day(20) : null,
    guide: page?.guide ?? null,
    published: true,
    version: 4,
    hasData: true,
    tools: { here: [], missing: [] },
  };
}
const find = (w: Workspace, id: string | undefined) => w.items.apps?.find((a) => a.id === id);

/** A header picture: a made-up screen of an app. */
const APP_FACE = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
<rect width="1280" height="720" fill="#f3f7fa"/><rect width="1280" height="96" fill="#173247"/>
<text x="48" y="62" font-family="sans-serif" font-size="36" fill="#fff">$</text>
<g fill="#fff" stroke="#d5e0e8" stroke-width="2"><rect x="48" y="144" width="380" height="140" rx="16"/><rect x="450" y="144" width="380" height="140" rx="16"/><rect x="852" y="144" width="380" height="140" rx="16"/><rect x="48" y="316" width="1184" height="356" rx="16"/></g>
<path d="M96 600L260 520L424 548L588 440L752 470L916 392L1080 420L1184 372" fill="none" stroke="#12a08a" stroke-width="8"/>
<path d="M96 500H1184" stroke="#e0693e" stroke-width="4" stroke-dasharray="14 10"/></svg>`;

const childrenOf = (items: Item[], folderId: string | undefined) =>
  items.filter((i) => i.folder === folderId);

const folderRow = (f: Folder, path: string, fileCount: number) => ({
  id: f.id,
  path,
  title: f.name,
  slug: f.slug,
  description: '',
  indexing: null,
  icon: f.icon ?? null,
  color: f.color ?? null,
  childFolderCount: 0,
  fileCount,
  createdAt: day(1),
  updatedAt: day(1),
});

const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
const fileRow = (f: Item, parentPath: string) => {
  const extension = f.title.split('.').at(-1)!;
  return {
    id: f.id,
    parentPath,
    filename: f.title,
    extension,
    mimeType: MIME[extension] ?? 'application/octet-stream',
    sizeBytes: 48_000 + f.title.length * 1_300,
    isText: false,
    summary: null,
    indexing: null,
    indexingApplied: null,
    createdAt: day(1),
    updatedAt: f.updatedAt,
  };
};

const pageDoc = (p: Item) => ({
  type: 'doc',
  content: [
    ...['What it is', 'What to do', 'Who to ask'].flatMap((text, i) => [
      { type: 'heading', attrs: { level: 2, id: `h${i}` }, content: [{ type: 'text', text }] },
      { type: 'paragraph', content: [{ type: 'text', text: p.text ?? 'No text yet.' }] },
    ]),
    ...(p.link
      ? [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'Read more',
                marks: [{ type: 'link', attrs: { href: `/pages/${p.link}` } }],
              },
            ],
          },
        ]
      : []),
  ],
});

/** The box's `tree_folder_items`. */
function treeAnswer(args: Record<string, unknown>, all: Folder[], items: Item[]) {
  const kind = args.kind as Kind;
  const folders = all
    .filter((f) => f.kind === kind)
    .map((f) => ({
      id: f.id,
      path: `${kind}.${f.slug}`,
      name: f.name,
      icon: f.icon ?? null,
      color: f.color ?? null,
      depth: 1,
      parentId: null,
      system: false,
      folderCount: 0,
      itemCount: childrenOf(items, f.id).length,
      workspaces: [],
      hasLink: false,
    }));
  const row = (i: Item) => ({
    id: i.id,
    title: i.title,
    icon: i.icon ?? null,
    color: i.color ?? null,
    subtype: kind === 'files' ? i.title.split('.').at(-1)! : null,
    state: null,
    updatedAt: i.updatedAt,
    workspaces: [],
    hasLink: false,
    ...(i.meta ? { meta: i.meta } : {}),
  });
  const byName = (a: Item, b: Item) => a.title.localeCompare(b.title);
  if (args.view === 'tags') {
    const counts = new Map<string, number>();
    for (const t of items.flatMap((i) => i.tags ?? [])) counts.set(t, (counts.get(t) ?? 0) + 1);
    return { kind, tags: [...counts].map(([tag, count]) => ({ tag, count })) };
  }
  if (args.view === 'names') {
    const q = String(args.q ?? '').toLowerCase();
    const ids = args.ids as string[] | undefined;
    const found = items
      .filter((i) => i.title.toLowerCase().includes(q))
      .filter((i) => !args.tag || i.tags?.includes(String(args.tag)))
      .filter((i) => !ids || ids.includes(i.id))
      .sort(byName);
    return {
      kind,
      folders: q
        ? folders.filter((f) => f.name.toLowerCase().includes(q)).map((f) => ({ ...f, crumbs: [] }))
        : [],
      items: found.map((i) => {
        const at = folders.find((f) => f.id === i.folder);
        return { ...row(i), crumbs: at ? [{ id: at.id, name: at.name }] : [] };
      }),
      nextCursor: null,
    };
  }
  const here = args.folder_id as string | undefined;
  const newest = (a: Item, b: Item) => b.updatedAt.localeCompare(a.updatedAt);
  return {
    kind,
    folder: folders.find((f) => f.id === here) ?? null,
    crumbs: [],
    folders: here ? [] : folders,
    items: childrenOf(items, here)
      .sort(args.sort === 'updated' ? newest : byName)
      .map(row),
    sort: args.sort ?? 'custom',
    nextCursor: null,
  };
}
