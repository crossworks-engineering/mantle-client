import { describe, expect, it } from 'vitest';
import {
  boardLayout,
  boardToOpen,
  bulletinOffered,
  bulletinHref,
  labelsOf,
  sharedBoardOf,
  showsFilter,
  withBulletin,
  type BulletinCard,
  type BulletinEntry,
} from './bulletin';

const card = (id: string, over: Partial<BulletinCard> = {}): BulletinCard => ({
  id,
  kind: 'page',
  title: id,
  summary: '',
  label: null,
  pinned: false,
  draft: false,
  at: '2026-12-01T00:00:00.000Z',
  cover: null,
  mime: null,
  ...over,
});
const many = (n: number, over: Partial<BulletinCard> = {}) =>
  Array.from({ length: n }, (_, i) => card(`c${i}`, over));
const ids = (cards: BulletinCard[]) => cards.map((c) => c.id);

describe('the Bulletin in the menu', () => {
  it('shows only while a workspace of the login has it on', () => {
    const groups = [{ label: 'Workspace', items: [{ href: '/pages' }, { href: '/bulletin' }] }];
    expect(withBulletin(groups, true)).toEqual(groups);
    expect(withBulletin(groups, false)).toEqual([
      { label: 'Workspace', items: [{ href: '/pages' }] },
    ]);
    expect(bulletinOffered('/pages', false)).toBe(true);
    expect(bulletinOffered('/bulletin', false)).toBe(false);
  });
});

describe('how a board falls into place', () => {
  it('has no lead when it is empty, and one lead alone', () => {
    expect(boardLayout([], false).lead).toBeNull();
    const one = boardLayout(many(1), false);
    expect(one.lead?.id).toBe('c0');
    expect([one.beside, one.pictures, one.list]).toEqual([[], [], []]);
  });

  it('puts three beside the lead, and the others under it', () => {
    const l = boardLayout(many(7), false);
    expect(ids(l.beside)).toEqual(['c1', 'c2', 'c3']);
    expect(ids(l.list)).toEqual(['c4', 'c5', 'c6']);
  });

  it('makes picture cards only when they fill a row', () => {
    const two = many(8).map((c, i) => (i === 4 || i === 6 ? { ...c, cover: 'x' } : c));
    expect(boardLayout(two, false).pictures).toEqual([]);
    expect(boardLayout(two, false).list).toHaveLength(4);
    const three = two.map((c, i) => (i === 7 ? { ...c, cover: 'x' } : c));
    expect(ids(boardLayout(three, false).pictures)).toEqual(['c4', 'c6', 'c7']);
    expect(ids(boardLayout(three, false).list)).toEqual(['c5']);
  });

  it('loses no card and shows none twice', () => {
    for (const n of [0, 1, 2, 3, 7, 60]) {
      const cards = many(n).map((c, i) => (i % 2 ? { ...c, cover: 'x' } : c));
      const l = boardLayout(cards, true);
      const shown = [...(l.lead ? [l.lead] : []), ...l.beside, ...l.pictures, ...l.list];
      expect(ids(shown).sort()).toEqual(ids(cards).sort());
    }
  });

  it('offers the types only where a choice helps', () => {
    const mixed = many(5).map((c, i) => card(c.id, { label: i ? 'Update' : 'News' }));
    expect(labelsOf([...mixed].reverse())).toEqual(['News', 'Update']);
    expect(showsFilter(mixed)).toBe(true);
    expect(showsFilter(mixed.slice(0, 4))).toBe(false);
    expect(showsFilter(many(9, { label: 'News' }))).toBe(false);
  });
});

describe('the Bulletin screen', () => {
  const entry = (id: string, on: boolean): BulletinEntry => ({ id, name: id, on, moderator: true });
  const boards = [entry('a', false), entry('b', true), entry('c', true)];

  it('opens the asked board, else the current one, else one that is on', () => {
    expect(boardToOpen(boards, 'c', 'a')?.id).toBe('c');
    expect(boardToOpen(boards, 'gone', 'a')?.id).toBe('a');
    expect(boardToOpen(boards, null, null)?.id).toBe('b');
    expect(boardToOpen([entry('a', false)], null, 'z')?.id).toBe('a');
    expect(boardToOpen([], null, null)).toBeUndefined();
  });

  it('opens each kind on its own screen', () => {
    expect(bulletinHref({ kind: 'page', id: '1' })).toBe('/pages/1');
    expect(bulletinHref({ kind: 'note', id: '1' })).toBe('/notes/1');
    expect(bulletinHref({ kind: 'file', id: '1' })).toBe('/files?file=1');
    expect(bulletinHref({ kind: 'present', id: '1' })).toBe('/present/1');
  });
});

describe("another box's board", () => {
  const board = {
    workspace: { id: 'w', name: 'W' },
    on: true,
    title: '',
    intro: '',
    moderator: false,
  };

  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

  it('is read as it came', () => {
    const cards = [card(id(1), { cover: id(2) })];
    expect(sharedBoardOf({ ...board, cards })?.cards).toEqual(cards);
  });

  it('is no board when its shape is not one', () => {
    for (const bad of [
      null,
      undefined,
      'text',
      {},
      { cards: [] },
      { ...board, cards: {} },
      { ...board, title: 1, cards: [] },
    ]) {
      expect(sharedBoardOf(bad)).toBeNull();
    }
  });

  it('leaves out a card it cannot show, and a type it does not know', () => {
    const odd = [null, 'x', { ...card(id(1)), kind: 'app' }, { ...card(id(2)), title: {} }];
    const typed = { ...card(id(3)), label: 'Gossip', cover: 7, mime: {} };
    expect(sharedBoardOf({ ...board, cards: [...odd, typed] })?.cards).toEqual([card(id(3))]);
  });

  it('takes no id that is not one, and no more cards than a board holds', () => {
    const bad = [card('../admin'), card(`${id(1)}/x`)];
    const path = card(id(2), { cover: '../../x' });
    expect(sharedBoardOf({ ...board, cards: [...bad, path] })?.cards).toEqual([card(id(2))]);
    const cards = Array.from({ length: 70 }, (_, n) => card(id(n)));
    expect(sharedBoardOf({ ...board, cards })?.cards).toEqual(cards.slice(0, 60));
  });
});
