import { describe, expect, it } from 'vitest';
import { ApiError } from '@mantle/web-ui/api-fetch';
import {
  PAGE_HISTORY_GONE,
  isDraftInTheWay,
  pageHistoryLoadError,
  pageHistoryRows,
  pageRestoreError,
  pageRestorePath,
  replaceDraftConfirm,
  type PageVersion,
} from './page-history';

const v = (seq: number, over: Partial<PageVersion> = {}): PageVersion => ({
  id: `s${seq}`,
  seq,
  pageVersion: seq,
  createdAt: `2026-12-1${seq}T10:00:00.000Z`,
  actor: 'owner',
  actorLoginId: null,
  ...over,
});

describe('pageHistoryRows', () => {
  it('puts the live page first, then the versions newest first', () => {
    const rows = pageHistoryRows({ updatedAt: '2026-12-20T00:00:00.000Z' }, [v(1), v(3), v(2)]);
    expect(rows.map((r) => r.label)).toEqual(['Live', 'v3', 'v2', 'v1']);
    expect(rows[0]).toMatchObject({ version: null, at: '2026-12-20T00:00:00.000Z' });
  });

  it('says who replaced a version, and when', () => {
    const [, row] = pageHistoryRows({}, [v(1, { actor: 'member' })]);
    expect(row).toMatchObject({ title: 'Replaced by a team member', at: v(1).createdAt });
  });
});

describe('the refusals', () => {
  it('a 404 is a page that is gone', () => {
    expect(pageHistoryLoadError(new ApiError('nope', 404))).toBe(PAGE_HISTORY_GONE);
  });

  it('a 409 with reason draft is a draft in the way, nothing else is', () => {
    expect(isDraftInTheWay(new ApiError('x', 409, { reason: 'draft' }))).toBe(true);
    expect(isDraftInTheWay(new ApiError('x', 409))).toBe(false);
    expect(isDraftInTheWay(new ApiError('x', 403, { reason: 'draft' }))).toBe(false);
  });

  it('a 403 says the person may read but not edit', () => {
    expect(pageRestoreError(new ApiError('x', 403))).toMatch(/cannot edit/);
  });

  it('names the restore route and the confirm', () => {
    expect(pageRestorePath('p1', 's2')).toBe('/api/pages/p1/history/s2/restore');
    expect(replaceDraftConfirm(2).title).toBe('Replace your draft with v2?');
  });
});
