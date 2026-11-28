/**
 * The words and times of the chat list and the transcript.
 */
import { describe, expect, it } from 'vitest';
import type { MessengerListRow, MessengerParticipant } from './dto';
import {
  agentIdOf,
  authorVia,
  badgeCount,
  directPeer,
  initials,
  listTime,
  otherPeople,
  presenceLine,
  previewLine,
  rowAddress,
  rowBadge,
  rowHighlighted,
  rowMatches,
  stampLabel,
  viaChip,
  viaLabel,
} from './format';

const NOW = new Date(2026, 9, 27, 15, 0, 0);
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const MIN = 60_000;

function person(id: string, name: string, leftAt: string | null = null): MessengerParticipant {
  return { kind: 'login', id, name, admin: false, leftAt };
}

function row(over: Partial<MessengerListRow> = {}): MessengerListRow {
  return {
    kind: 'direct',
    id: 'c1',
    title: 'Ann Lee',
    lastSeq: 4,
    lastMessageAt: ago(MIN),
    preview: { authorName: 'Ann Lee', text: 'See you', authorKind: 'login' },
    unread: 0,
    mention: false,
    muted: false,
    favourite: false,
    participants: [person('me', 'Jo Me'), person('ann', 'Ann Lee')],
    ...over,
  };
}

describe('listTime', () => {
  it('reads like the reference list: minutes, hours, Yesterday, days', () => {
    expect(listTime(null, NOW)).toBe('');
    expect(listTime(ago(10_000), NOW)).toBe('Just now');
    expect(listTime(ago(MIN), NOW)).toBe('1 minute');
    expect(listTime(ago(10 * MIN), NOW)).toBe('10 minutes');
    expect(listTime(ago(3 * 60 * MIN), NOW)).toBe('3 hours');
    expect(listTime(new Date(2026, 9, 26, 23, 0).toISOString(), NOW)).toBe('Yesterday');
    expect(listTime(new Date(2026, 9, 14, 12, 0).toISOString(), NOW)).toBe('13 days');
    expect(listTime(new Date(2026, 9, 26, 12, 0).toISOString(), NOW)).toBe('Yesterday');
    expect(listTime('nonsense', NOW)).toBe('');
  });

  it('a long-ago chat shows its date', () => {
    expect(listTime(new Date(2026, 4, 1).toISOString(), NOW)).toBe('1 May 2026');
  });
});

describe('stampLabel', () => {
  it('says Today and Yesterday, then the weekday and date', () => {
    expect(stampLabel(new Date(2026, 9, 27, 9, 5).toISOString(), NOW)).toBe('Today 09:05');
    expect(stampLabel(new Date(2026, 9, 26, 9, 5).toISOString(), NOW)).toBe('Yesterday 09:05');
    expect(stampLabel(new Date(2026, 9, 12, 9, 5).toISOString(), NOW)).toBe('Mon 12 Oct, 09:05');
  });

  it('adds the year when it is not this year, and the clock is 24 hour', () => {
    expect(stampLabel(new Date(2025, 9, 13, 21, 5).toISOString(), NOW)).toBe(
      'Mon 13 Oct 2025, 21:05',
    );
  });
});

describe('initials', () => {
  it('takes the first and last word, or two letters of one', () => {
    expect(initials('Ann Marie Lee')).toBe('AL');
    expect(initials('ann')).toBe('AN');
    expect(initials('  ')).toBe('?');
    expect(initials(null)).toBe('?');
  });
});

describe('people', () => {
  it('the others are everyone but me still in the chat', () => {
    const ps = [person('me', 'Me'), person('a', 'A'), person('b', 'B', '2026-10-01')];
    expect(otherPeople(ps, 'me').map((p) => p.id)).toEqual(['a']);
  });

  it('a direct chat has one peer; a group has none', () => {
    expect(directPeer(row(), 'me')?.id).toBe('ann');
    expect(directPeer(row({ kind: 'group' }), 'me')).toBeNull();
  });
});

describe('previewLine', () => {
  it('their line plain, mine with a tick', () => {
    expect(previewLine(row(), 'me')).toEqual({ mine: false, text: 'See you' });
    const mine = row({ preview: { authorName: 'Jo Me', text: 'Ok', authorKind: 'login' } });
    expect(previewLine(mine, 'me')).toEqual({ mine: true, text: 'Ok' });
  });

  it('a group says You: on mine and the first name on theirs', () => {
    const g = row({ kind: 'group' });
    expect(previewLine(g, 'me')?.text).toBe('Ann: See you');
    const mine = row({
      kind: 'group',
      preview: { authorName: 'Jo Me', text: 'Ok', authorKind: 'login' },
    });
    expect(previewLine(mine, 'me')).toEqual({ mine: true, text: 'You: Ok' });
  });

  it('a deleted last line says so; no line at all is null', () => {
    const d = row({ preview: { authorName: 'Ann Lee', text: '', authorKind: 'login' } });
    expect(previewLine(d, 'me')?.text).toBe('This message was deleted');
    expect(previewLine(row({ preview: null }), 'me')).toBeNull();
  });

  it('one line, whatever the body holds', () => {
    const r = row({ preview: { authorName: 'Ann Lee', text: 'a\n\n b', authorKind: 'login' } });
    expect(previewLine(r, 'me')?.text).toBe('a b');
  });

  it('names who sent a line through a credential, and through what', () => {
    const viaAnn = {
      authorName: 'Ann Lee',
      text: 'Done',
      authorKind: 'login' as const,
      via: 'Claude Code',
    };
    expect(previewLine(row({ preview: viaAnn }), 'me')?.text).toBe('Ann via Claude Code: Done');
    expect(previewLine(row({ kind: 'group', preview: viaAnn }), 'me')?.text).toBe(
      'Ann via Claude Code: Done',
    );
    const mine = row({
      kind: 'group',
      preview: { authorName: 'Jo Me', text: 'Ok', authorKind: 'login', via: 'My key' },
    });
    expect(previewLine(mine, 'me')).toEqual({ mine: true, text: 'You via My key: Ok' });
    expect(previewLine(row({ ...mine, kind: 'direct' }), 'me')?.text).toBe('You via My key: Ok');
    const nameless = row({
      preview: { authorName: null, text: 'Hi', authorKind: 'login', via: 'Peer' },
    });
    expect(previewLine(nameless, 'me')?.text).toBe('Someone via Peer: Hi');
  });

  it('shows no "via" for a browser session or a system line', () => {
    const none = row({
      preview: { authorName: 'Ann Lee', text: 'Hi', authorKind: 'login', via: null },
    });
    expect(previewLine(none, 'me')?.text).toBe('Hi');
    const blank = row({
      preview: { authorName: 'Ann Lee', text: 'Hi', authorKind: 'login', via: '  ' },
    });
    expect(previewLine(blank, 'me')?.text).toBe('Hi');
    const sys = row({
      kind: 'group',
      preview: { authorName: null, text: 'Ann added Bo', authorKind: 'system', via: 'Claude Code' },
    });
    expect(previewLine(sys, 'me')?.text).toBe('Ann added Bo');
  });
});

describe('rowMatches', () => {
  it('finds a chat by title, a person or the last line', () => {
    expect(rowMatches(row(), '')).toBe(true);
    expect(rowMatches(row(), 'ann')).toBe(true);
    expect(rowMatches(row(), 'jo')).toBe(true);
    expect(rowMatches(row(), 'see')).toBe(true);
    expect(rowMatches(row(), 'zebra')).toBe(false);
  });
});

describe('presenceLine', () => {
  it('a direct chat says Online or Offline; a group counts its members', () => {
    expect(presenceLine(row(), 'me', new Set(['ann']))).toBe('Online');
    expect(presenceLine(row(), 'me', new Set())).toBe('Offline');
    const g = row({
      kind: 'group',
      participants: [person('me', 'Me'), person('a', 'A'), person('b', 'B')],
    });
    expect(presenceLine(g, 'me', new Set(['a']))).toBe('3 members, 1 online');
    expect(presenceLine(g, 'me', new Set())).toBe('3 members');
  });
});

describe('badgeCount', () => {
  it('caps at 99+', () => {
    expect(badgeCount(3)).toBe('3');
    expect(badgeCount(120)).toBe('99+');
  });
});

describe('row addresses', () => {
  it('keeps conversation ids and agent ids apart', () => {
    expect(rowAddress(row())).toBe('c1');
    expect(rowAddress(row({ kind: 'agent', id: 'a9' }))).toBe('agent:a9');
    expect(agentIdOf('agent:a9')).toBe('a9');
    expect(agentIdOf('c1')).toBeNull();
    expect(agentIdOf('agent:')).toBeNull();
    expect(agentIdOf(null)).toBeNull();
  });
});

describe('rowHighlighted', () => {
  it('marks a row with a line waiting', () => {
    expect(rowHighlighted({ unread: 1, muted: false }, false)).toBe(true);
  });

  it('leaves a read row, a muted row and the open row alone', () => {
    expect(rowHighlighted({ unread: 0, muted: false }, false)).toBe(false);
    expect(rowHighlighted({ unread: 3, muted: true }, false)).toBe(false);
    expect(rowHighlighted({ unread: 3, muted: false }, true)).toBe(false);
  });
});

describe('rowBadge', () => {
  const r = (unread: number, over: { muted?: boolean; mention?: boolean } = {}) => ({
    unread,
    muted: false,
    mention: false,
    ...over,
  });
  it('hides at 0', () => {
    expect(rowBadge(r(0))).toBeNull();
    expect(rowBadge(r(0, { mention: true }))).toBeNull();
  });
  it('shows the count, capped at 99+', () => {
    expect(rowBadge(r(4))).toEqual({ text: '4', label: '4 unread', muted: false, mention: false });
    expect(rowBadge(r(99))?.text).toBe('99');
    expect(rowBadge(r(100))?.text).toBe('99+');
    expect(rowBadge(r(100))?.label).toBe('100 unread');
  });
  it('carries muted and the mention mark', () => {
    expect(rowBadge(r(2, { muted: true, mention: true }))).toMatchObject({
      label: '2 unread, muted',
      muted: true,
      mention: true,
    });
  });
  it('reads a broken count as none', () => {
    expect(rowBadge(r(Number.NaN))).toBeNull();
    expect(rowBadge(r(-3))).toBeNull();
    expect(rowBadge(r(Number.POSITIVE_INFINITY))).toBeNull();
  });
});

describe('viaChip', () => {
  const line = { authorKind: 'login' as const, authorName: 'Ann Lee', via: 'Claude Code' };
  it('marks a line sent through a credential, mine included', () => {
    expect(viaChip(line)).toEqual({
      text: 'via Claude Code',
      title: 'Sent through Claude Code, an external agent or key on Ann Lee’s account',
    });
    expect(viaChip({ ...line, authorName: null })?.title).toContain('on Someone’s account');
    expect(viaChip({ ...line, via: 'API key' })?.text).toBe('via API key');
  });

  it('shows nothing for a browser session, a blank label or a system line', () => {
    expect(viaChip({ ...line, via: null })).toBeNull();
    expect(viaChip({ ...line, via: undefined })).toBeNull();
    expect(viaChip({ ...line, via: ' ' })).toBeNull();
    expect(viaChip({ ...line, authorKind: 'system', authorName: null })).toBeNull();
  });
});

describe('authorVia and viaLabel', () => {
  it('reads "Name via Label", or the name alone', () => {
    expect(authorVia('Ann', 'Claude Code')).toBe('Ann via Claude Code');
    expect(authorVia('Ann', ' Peer ')).toBe('Ann via Peer');
    expect(authorVia('Ann', null)).toBe('Ann');
    expect(authorVia('Ann', undefined)).toBe('Ann');
    expect(viaLabel('')).toBeNull();
  });
});
