import { describe, expect, it } from 'vitest';
import {
  appCoverPath,
  appsViewKey,
  galleryTags,
  gallerySections,
  parseAppsView,
  type GalleryListRow,
  type GalleryTreeRow,
} from './apps-gallery';

const row = (id: string, title: string, crumbs: Array<[string, string]> = []): GalleryTreeRow => ({
  id,
  title,
  icon: null,
  color: null,
  updatedAt: '2026-12-22T00:00:00Z',
  crumbs: crumbs.map(([cid, name]) => ({ id: cid, name })),
});

const list: GalleryListRow[] = [
  { id: 'a', description: 'Trace circuits', summary: null, tags: ['electrical'] },
  { id: 'b', description: null, summary: 'Daily handover', tags: ['daily'] },
  { id: 'c', description: '  ', summary: null, tags: ['electrical', 'daily'] },
];

describe('gallerySections', () => {
  const rows = [
    row('c', 'cable schedule', [['f1', 'Electrical']]),
    row('a', 'Circuitizer', [['f1', 'Electrical']]),
    row('b', 'Shift handover', [
      ['f2', 'Operations'],
      ['f3', 'Daily'],
    ]),
    row('d', 'Welcome'),
  ];

  it('puts the top level first, then folders by path, apps by name', () => {
    const s = gallerySections(rows, list);
    expect(s.map((x) => x.key)).toEqual(['', 'f1', 'f3']);
    expect(s[1]!.cards.map((c) => c.title)).toEqual(['cable schedule', 'Circuitizer']);
    expect(s[2]!.path).toEqual(['Operations', 'Daily']);
  });

  it('takes the description, else the summary, else nothing', () => {
    const cards = gallerySections(rows, list).flatMap((x) => x.cards);
    const blurb = (id: string) => cards.find((c) => c.id === id)!.blurb;
    expect(blurb('a')).toBe('Trace circuits');
    expect(blurb('b')).toBe('Daily handover');
    expect(blurb('c')).toBeNull();
    expect(blurb('d')).toBeNull();
  });

  it('filters by words and by tag, and drops an empty folder', () => {
    expect(gallerySections(rows, list, { q: 'HANDOVER' }).map((x) => x.key)).toEqual(['f3']);
    expect(gallerySections(rows, list, { q: 'electrical' }).map((x) => x.key)).toEqual(['f1']);
    expect(
      gallerySections(rows, list, { tag: 'daily' }).flatMap((x) => x.cards.map((c) => c.id)),
    ).toEqual(['c', 'b']);
  });
});

describe('galleryTags', () => {
  it('ranks by use, then by name', () => {
    expect(galleryTags(list)).toEqual(['daily', 'electrical']);
    expect(galleryTags(list, 1)).toEqual(['daily']);
  });
});

describe('the header picture', () => {
  it('is on a card only when the app has one, and a new one has a new path', () => {
    const at = '2026-12-22T10:00:00.000Z';
    const cards = gallerySections(
      [row('a', 'A'), row('b', 'B')],
      [{ ...list[0]!, coverAt: at }, list[1]!],
    ).flatMap((s) => s.cards);
    expect(cards.map((c) => c.cover)).toEqual([
      `/api/apps/a/cover?v=${encodeURIComponent(at)}`,
      null,
    ]);
    expect(appCoverPath('a', { coverAt: null })).toBeNull();
  });
});

describe('the remembered view', () => {
  it('is kept per login, and only a known value counts', () => {
    expect(appsViewKey(null)).toBeNull();
    expect(appsViewKey('L1')).toBe('apps:view:L1');
    expect(parseAppsView('folders')).toBe('folders');
    expect(parseAppsView('grid')).toBeNull();
  });
});
