import { describe, expect, it } from 'vitest';
import {
  SHARED_KINDS,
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
  sharedScreenOf,
  sharedRevealUrl,
  sharedScreens,
  sharedSecretOf,
  sharedTaskFilePath,
  sharedWorkspacesOf,
  withBulletins,
  withKbs,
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

  it('names one screen of it, with only what the query holds', () => {
    const ref = { box: BOX, ws: WS };
    expect(sharedHref(ref, 'pages')).toBe(`/shared/${BOX}.${WS}/pages`);
    expect(sharedHref(ref, 'files', { folder: null, item: FILE, q: 'a b' })).toBe(
      `/shared/${BOX}.${WS}/files?item=${FILE}&q=a+b`,
    );
  });

  it('names the workspace on every read and every file', () => {
    const ref = { box: BOX, ws: WS };
    expect(sharedReadUrl(ref, 'app_list')).toBe(`/api/shared/${BOX}/app_list?ws=${WS}`);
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

  it("names the task that holds a task's file", () => {
    expect(sharedTaskFilePath({ box: BOX, ws: WS }, WS, FILE, 'thumb')).toBe(
      `/api/shared/${BOX}/files/${FILE}?thumb=1&ws=${WS}&task=${WS}`,
    );
  });

  it('opens an item on its own box', () => {
    expect(itemOnBox(box(), 'pages', FILE)).toBe(`https://site.example.com/pages/${FILE}`);
    expect(itemOnBox(box(), 'files')).toBe('https://site.example.com/files');
  });
});

describe('the screens of a shared workspace', () => {
  it('are the kinds that hold something, the Bulletin first', () => {
    const w = { id: WS, name: 'Safety' };
    expect(sharedScreens({ ...w, items: { apps: 2, files: 1, tables: 4, contacts: 3 } })).toEqual([
      'files',
      'tables',
      'apps',
    ]);
    expect(sharedScreens({ ...w, items: { pages: 1 }, bulletin: true })).toEqual([
      'bulletin',
      'pages',
    ]);
    expect(sharedScreens({ ...w, items: {} })).toEqual([]);
    // A box that cannot say what it holds.
    expect(sharedScreens(w)).toEqual([...SHARED_KINDS]);
  });

  it('are known by name', () => {
    expect(sharedScreenOf('pages')).toBe('pages');
    expect(sharedScreenOf('bulletin')).toBe('bulletin');
    for (const no of [null, undefined, '_', 'contacts', 'toString']) {
      expect(sharedScreenOf(no)).toBeNull();
    }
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

describe('which workspaces have a Bulletin to show', () => {
  const list = [
    { id: WS, name: 'Safety' },
    { id: FILE, name: 'Engineering' },
  ];
  const shown = (answer: unknown) =>
    withBulletins(list, answer)
      .filter((w) => w.bulletin)
      .map((w) => w.name);

  it('are the ones that are on and have a card', () => {
    expect(shown({ workspaces: [{ id: WS, on: true, cards: 3 }] })).toEqual(['Safety']);
    expect(shown({ workspaces: [{ id: WS, on: true, cards: 0 }] })).toEqual([]);
    expect(shown({ workspaces: [{ id: WS, on: false, cards: 3 }] })).toEqual([]);
    // An older box does not count its cards.
    expect(shown({ workspaces: [{ id: WS, on: true }] })).toEqual(['Safety']);
  });

  it('are none when the box has no Bulletins', () => {
    for (const bad of [undefined, null, 'x', {}]) expect(shown(bad)).toEqual([]);
  });
});

describe('which workspaces have a knowledge base', () => {
  const list = [
    { id: WS, name: 'Safety', items: { files: 2 } },
    { id: FILE, name: 'Engineering', items: { files: 2 } },
  ];

  it('are the ones whose box says it is on; their Pages show, also with files alone', () => {
    const [safety, engineering] = withKbs(list, {
      workspaces: [{ id: WS, on: true }, { id: FILE, on: false }, null],
    });
    expect([safety!.kb, engineering!.kb]).toEqual([true, false]);
    expect(sharedScreens(safety!)).toEqual(['files', 'pages']);
    expect(sharedScreens(engineering!)).toEqual(['files']);
  });

  it('are none when the box is from before it', () => {
    for (const bad of [undefined, null, 'x', {}]) {
      expect(withKbs(list, bad).map((w) => w.kb)).toEqual([false, false]);
    }
  });
});

describe('the menu of shared workspaces', () => {
  const other = '44444444-4444-4444-8444-444444444444';

  it('has a heading per workspace with its box, and a row per kind that holds items', () => {
    const groups = sharedMenu([
      {
        box: box(),
        workspaces: [
          { id: WS, name: 'Safety', items: { pages: 2 }, bulletin: true },
          { id: FILE, name: 'Empty', items: {} },
        ],
      },
      {
        box: box({ id: other, name: 'Head office' }),
        workspaces: [
          { id: WS, name: 'Safety', items: { files: 1 } },
          { id: FILE, name: 'App Library', items: { apps: 9, files: 2 } },
        ],
      },
    ]);
    expect(groups.map((g) => [g.title, g.subtitle, g.items.map((i) => i.name)])).toEqual([
      ['App Library', 'Head office', ['Files', 'Apps']],
      ['Safety', 'Head office', ['Files']],
      ['Safety', 'Site', ['Bulletin', 'Pages']],
    ]);
    expect(groups[2]!.items[1]!.href).toBe(`/shared/${BOX}.${WS}/pages`);
    expect(new Set(groups.map((g) => g.label)).size).toBe(3);
  });

  it('says it when a box does not answer; a box that shares nothing has no heading', () => {
    expect(sharedMenu([{ box: box(), workspaces: null }])).toEqual([
      {
        label: `shared:${BOX}`,
        title: 'Site',
        items: [{ name: 'No answer', href: `/shared/${BOX}`, screen: null }],
      },
    ]);
    expect(sharedMenu([{ box: box(), workspaces: [] }])).toEqual([]);
  });

  it('sits after Workspace', () => {
    const groups = [{ label: 'Workspace' }, { label: 'Review' }];
    expect(withShared(groups, [{ label: 'a' }, { label: 'b' }]).map((g) => g.label)).toEqual([
      'Workspace',
      'a',
      'b',
      'Review',
    ]);
    expect(withShared(groups, [])).toEqual(groups);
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
          { type: 'image', attrs: { presentId: FILE } },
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
      { box: BOX, ws: WS },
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
      // A drawing and a canvas open here.
      `/shared/${BOX}.${WS}/draw?item=${FILE}`,
      `/shared/${BOX}.${WS}/present?item=${FILE}`,
      'https://site.example.com/notes/1',
      '//e.com',
    ]);
  });
});

describe('a shared secret', () => {
  it('is revealed in the workspace that shares it', () => {
    expect(sharedRevealUrl({ box: BOX, ws: WS }, FILE)).toBe(
      `/api/shared/${BOX}/secrets/${FILE}/reveal?ws=${WS}`,
    );
  });

  it('is text and counts, whatever its box answers', () => {
    const data = { description: 'The gate', kind: 'password', has_note: true, field_count: 2 };
    expect(sharedSecretOf({ title: 'PIN', tags: ['gate', 7], data, updatedAt: 'now' })).toEqual({
      title: 'PIN',
      description: 'The gate',
      kind: 'password',
      tags: ['gate'],
      hasNote: true,
      fieldCount: 2,
      updatedAt: 'now',
    });
    const none = { title: '', description: '', kind: null, tags: [], hasNote: false };
    for (const bad of [null, 'x', {}, { title: {}, tags: 'x', data: { kind: 3 } }]) {
      expect(sharedSecretOf(bad)).toEqual({ ...none, fieldCount: 0, updatedAt: null });
    }
  });
});
