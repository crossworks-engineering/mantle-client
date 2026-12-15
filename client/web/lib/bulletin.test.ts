import { describe, expect, it } from 'vitest';
import { NAV_GROUPS } from '@mantle/web-ui/layout/nav-items';
import { areaForPath } from './workspaces';
import { bulletinNotice, bulletinOpen, type BulletinCard } from './bulletin';

const card: BulletinCard = {
  id: 'r 1',
  title: 'Safety week',
  type: 'News',
  date: '2026-12-01',
  summary: null,
  cover: null,
  pinned: false,
  kind: 'page',
  url: 'https://source.example/s/pagetoken1',
};

describe('the Bulletin board', () => {
  it('reads a page in the app, and opens a present or a link in a new tab', () => {
    expect(bulletinOpen(card)).toEqual({ inApp: true, href: '/bulletin?item=r%201' });
    expect(
      bulletinOpen({ ...card, kind: 'present', url: 'https://source.example/s/presenttok' }),
    ).toEqual({
      inApp: false,
      href: 'https://source.example/s/presenttok',
    });
    expect(bulletinOpen({ ...card, kind: 'link', url: 'https://intranet.example/news' })).toEqual({
      inApp: false,
      href: 'https://intranet.example/news',
    });
  });

  it('shows a notice for no feed, a source that is down, and an empty feed', () => {
    expect(bulletinNotice({ state: 'unset' })).toMatch(/No bulletin feed is set/);
    expect(
      bulletinNotice({
        state: 'down',
        source: 'https://source.example',
        reason: 'The source box did not answer.',
      }),
    ).toBe(
      'The bulletin could not be read from https://source.example. The source box did not answer. Try again later.',
    );
    expect(bulletinNotice({ state: 'ok', source: 'https://source.example', cards: [] })).toBe(
      'The bulletin has no items yet.',
    );
    expect(
      bulletinNotice({ state: 'ok', source: 'https://source.example', cards: [card] }),
    ).toBeNull();
  });

  it('sits in the Workspace menu, after Pages', () => {
    const hrefs = NAV_GROUPS.find((g) => g.label === 'Workspace')!.items.map((i) => i.href);
    expect(hrefs.indexOf('/bulletin')).toBe(hrefs.indexOf('/pages') + 1);
  });

  // Every login may open /bulletin: its routes serve members, so the menu
  // item shows to them too (when the switch is on, lib/edition-features.ts).
  it('every login may open /bulletin', () => {
    expect(areaForPath('/bulletin')).toBeNull();
  });
});
