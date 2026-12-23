import { describe, expect, it } from 'vitest';
import {
  folderTrail,
  folderWalk,
  itemOnBox,
  looseFiles,
  sharedAssetPath,
  sharedFilePath,
  sharedHref,
  sharedMenu,
  sharedPageDoc,
  sharedReadUrl,
  sharedRefOf,
  sharedTabOf,
  sharedWorkspacesOf,
  withShared,
  type SharedBox,
} from './shared-boxes';

const BOX = '11111111-1111-4111-8111-111111111111';
const WS = '22222222-2222-4222-8222-222222222222';
const FILE = '33333333-3333-4333-8333-333333333333';
const box = (over: Partial<SharedBox> = {}): SharedBox => ({
  id: BOX,
  name: 'Site',
  url: 'https://site.example.com/',
  workspaces: [],
  ...over,
});

describe('the address of a shared workspace', () => {
  it('goes there and back, and refuses what is not one', () => {
    const ref = { box: BOX, ws: WS };
    expect(sharedHref(ref)).toBe(`/shared/${BOX}.${WS}`);
    expect(sharedRefOf(`${BOX}.${WS}`)).toEqual(ref);
    expect(sharedRefOf(BOX)).toEqual({ box: BOX, ws: null });
    for (const bad of [undefined, '', '_', `${BOX}.`, `${BOX}.${WS}.x`, `../${BOX}`]) {
      expect(sharedRefOf(bad)).toBeNull();
    }
  });

  it('names the workspace on every read and every file', () => {
    const ref = { box: BOX, ws: WS };
    expect(sharedReadUrl(ref, 'page_list')).toBe(`/api/shared/${BOX}/page_list?ws=${WS}`);
    const url = new URL(sharedReadUrl(ref, 'page_get', { id: FILE }), 'http://x');
    expect(JSON.parse(url.searchParams.get('args')!)).toEqual({ id: FILE });
    expect(url.searchParams.get('ws')).toBe(WS);
    expect(sharedFilePath(ref, FILE, 'raw', 'a b.pdf')).toBe(
      `/api/shared/${BOX}/files/${FILE}?raw=1&ws=${WS}&name=a+b.pdf`,
    );
  });

  it('maps a stored picture to the shared file, and nothing else of the box', () => {
    const ref = { box: BOX, ws: WS };
    expect(sharedAssetPath(ref, `/api/files/files/${FILE}?raw=1`)).toBe(
      `/api/shared/${BOX}/files/${FILE}?raw=1&ws=${WS}`,
    );
    expect(sharedAssetPath(ref, `/api/draws/${FILE}/svg?raw=1`)).toBeNull();
    expect(sharedAssetPath(ref, '//else.example.com/a.png')).toBeNull();
    expect(sharedAssetPath(ref, 'https://else.example.com/a.png')).toBe(
      'https://else.example.com/a.png',
    );
  });

  it('opens an item on its own box', () => {
    expect(itemOnBox(box(), 'pages', FILE)).toBe(`https://site.example.com/pages/${FILE}`);
    expect(itemOnBox(box(), 'files')).toBe('https://site.example.com/files');
  });
});

describe('the tabs of a shared workspace', () => {
  it('opens on the Bulletin when there is one, else on Files', () => {
    expect(sharedTabOf(null, true)).toBe('bulletin');
    expect(sharedTabOf(null)).toBe('files');
    expect(sharedTabOf('pages', true)).toBe('pages');
    expect(sharedTabOf('apps')).toBe('apps');
    // A link to a Bulletin that is no more.
    expect(sharedTabOf('bulletin')).toBe('files');
    expect(sharedTabOf('gossip', true)).toBe('files');
  });

  it("opens the Bulletin's own screen on its box", () => {
    expect(itemOnBox({ url: 'https://box.example/' }, 'bulletin', 'w')).toBe(
      'https://box.example/bulletin?workspace=w',
    );
  });
});

describe('what a box answers for its workspaces', () => {
  it('is its list, and never breaks the menu when it is something else', () => {
    const good = { id: WS, name: 'Safety' };
    expect(sharedWorkspacesOf({ workspaces: [good, { id: 'x' }, null, 4] })).toEqual([good]);
    for (const bad of [undefined, null, [], 'x', {}, { workspaces: {} }]) {
      expect(sharedWorkspacesOf(bad)).toBeNull();
    }
  });
});

describe('the Shared menu', () => {
  const other = '44444444-4444-4444-8444-444444444444';

  it('has a row per workspace, with its box where two share a name', () => {
    const rows = sharedMenu([
      {
        box: box(),
        workspaces: [
          { id: WS, name: 'Safety' },
          { id: FILE, name: 'Engineering' },
        ],
      },
      { box: box({ id: other, name: 'Head office' }), workspaces: [{ id: WS, name: 'safety' }] },
    ]);
    expect(rows.map((r) => r.name)).toEqual([
      'Engineering',
      'safety (Head office)',
      'Safety (Site)',
    ]);
  });

  it('says it when a box does not answer; a box that shares nothing has no row', () => {
    expect(sharedMenu([{ box: box(), workspaces: null }])).toEqual([
      { name: 'Site (no answer)', href: `/shared/${BOX}` },
    ]);
    expect(sharedMenu([{ box: box(), workspaces: [] }])).toEqual([]);
  });

  it('sits after Workspace', () => {
    const groups = [{ label: 'Workspace' }, { label: 'Review' }];
    expect(withShared(groups, { label: 'Shared' }).map((g) => g.label)).toEqual([
      'Workspace',
      'Shared',
      'Review',
    ]);
    expect(withShared(groups, null)).toEqual(groups);
  });
});

describe('the folders of a share', () => {
  const f = (id: string, path: string) => ({ id, path, childFolderCount: 9 });

  it('hangs a folder whose parent is not shared under the nearest one that is', () => {
    const walk = folderWalk([
      f('root', 'files'),
      f('a', 'files.work'),
      f('b', 'files.work.hidden.pumps'),
      f('c', 'files.secret.valves'),
      f('d', 'files.other.valves'),
    ]);
    expect(walk.map((w) => [w.id, w.path, w.source, w.childFolderCount])).toEqual([
      ['a', 'files.a', 'files.work', 1],
      ['b', 'files.a.b', 'files.work.hidden.pumps', 0],
      ['c', 'files.c', 'files.secret.valves', 0],
      ['d', 'files.d', 'files.other.valves', 0],
    ]);
    expect(folderTrail(walk, 'b').map((w) => w.id)).toEqual(['a', 'b']);
    expect(folderTrail(walk, 'gone')).toEqual([]);
  });

  it('finds the files shared on their own', () => {
    const walk = folderWalk([f('a', 'files.work')]);
    expect(looseFiles([{ path: 'files.work' }, { path: 'files.home' }], walk)).toEqual([
      { path: 'files.home' },
    ]);
  });
});

describe('a shared page', () => {
  it('keeps its text and pictures, and links what lives on the other box', () => {
    const picture = { type: 'image', attrs: { nodeId: FILE } };
    const out = sharedPageDoc(
      {
        type: 'doc',
        content: [
          picture,
          { type: 'childPage', attrs: { pageId: FILE, title: 'Valves' } },
          { type: 'folderIndex', attrs: {} },
          { type: 'image', attrs: { drawId: FILE } },
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'in', marks: [{ type: 'link', attrs: { href: '/notes/1' } }] },
              { type: 'text', text: 'out', marks: [{ type: 'link', attrs: { href: '//e.com' } }] },
            ],
          },
        ],
      },
      box(),
    );
    const hrefs: unknown[] = [];
    const walk = (n: { marks?: { attrs?: Record<string, unknown> }[]; content?: unknown[] }) => {
      for (const m of n.marks ?? []) hrefs.push(m.attrs?.href);
      for (const c of n.content ?? []) walk(c as never);
    };
    walk(out);
    expect(out.content![0]).toEqual(picture);
    expect(hrefs).toEqual([
      `https://site.example.com/pages/${FILE}`,
      'https://site.example.com/pages',
      `https://site.example.com/draw/${FILE}`,
      'https://site.example.com/notes/1',
      '//e.com',
    ]);
  });
});
