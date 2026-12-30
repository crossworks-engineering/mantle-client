import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  adoptApp,
  adoptTargets,
  hasNewerVersion,
  sharedAppRows,
  sharedAppSandboxProps,
  updateFromSource,
} from './app-adopt';
import { gallerySections } from './apps-gallery';
import type { ShellWorkspace } from './workspaces';

const BOX = '11111111-1111-4111-8111-111111111111';
const WS = '22222222-2222-4222-8222-222222222222';
const APP = '33333333-3333-4333-8333-333333333333';

const answer = (body: unknown, status = 200) => {
  const calls: { url: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  });
  return calls;
};
afterEach(() => vi.unstubAllGlobals());

describe('adopting an app', () => {
  it('reads it from the shared workspace and lands it in the one picked here', async () => {
    const calls = answer({ id: 'new' }, 201);
    await adoptApp({ peerId: BOX, appId: APP, ws: WS }, '  My copy ', 'here');
    expect(calls[0]!.url).toContain(`/api/shared/${BOX}/apps/${APP}?ws=here`);
    expect(calls[0]!.body).toEqual({ from: WS, title: 'My copy' });
  });

  it('offers the workspaces the login moderates, the current one first', () => {
    const ws = (id: string, more: Partial<ShellWorkspace> = {}) =>
      ({ id, name: id, isAdmin: false, moderator: true, ...more }) as ShellWorkspace;
    const all = [
      ws('b'),
      ws('reads', { moderator: false }),
      ws('mine', { private: true }),
      ws('a'),
    ];
    expect(adoptTargets(all, null).map((w) => w.id)).toEqual(['mine', 'a', 'b']);
    expect(adoptTargets(all, 'b').map((w) => w.id)).toEqual(['b', 'mine', 'a']);
    // A workspace it only reads is never the pick.
    expect(adoptTargets(all, 'reads')[0]!.id).toBe('mine');
  });
});

describe('an update from the source', () => {
  it('is a question while the person has something to say yes to', async () => {
    answer({ error: 'x', reason: 'draft' }, 409);
    expect(await updateFromSource(APP, {})).toEqual({ ask: { reason: 'draft' } });
    const schema = { sql: 'create table t (a);', hash: 'h' };
    answer({ error: 'x', reason: 'schema', schema }, 409);
    expect(await updateFromSource(APP, { discardDraft: true })).toEqual({
      ask: { reason: 'schema', schema },
    });
    // A refusal that asks nothing is an error.
    answer({ error: 'Another import is running.' }, 409);
    await expect(updateFromSource(APP, {})).rejects.toThrow('Another import');
  });

  it('is there when neither the live copy nor the draft holds that version', () => {
    const adoptedFrom = { peerId: BOX, box: 'HQ', appId: APP, version: 3, at: '' };
    expect(hasNewerVersion({ adoptedFrom }, { version: 3 })).toBe(false);
    expect(hasNewerVersion({ adoptedFrom }, { version: 4 })).toBe(true);
    expect(hasNewerVersion({ adoptedFrom, adoptedNextVersion: 4 }, { version: 4 })).toBe(false);
    expect(hasNewerVersion({}, { version: 4 })).toBe(false);
  });
});

describe('the apps of a shared workspace', () => {
  it('are Gallery cards in their folders, the published ones only', () => {
    const app = (id: string, more = {}) => ({ id, name: id, updatedAt: '', ...more });
    const { rows, list } = sharedAppRows([
      app('one', { folder: 'Work / Reports', coverAt: 'T', description: 'A report' }),
      app('two'),
      app('draft', { hasBuild: false }),
    ]);
    const sections = gallerySections(rows, list, {}, (id, a) => (a?.coverAt ? `pic:${id}` : null));
    expect(sections.map((s) => [s.path, s.cards.map((c) => [c.id, c.cover, c.blurb])])).toEqual([
      [[], [['two', null, null]]],
      [['Work', 'Reports'], [['one', 'pic:one', 'A report']]],
    ]);
  });
});

describe('a preview of a shared app', () => {
  const ref = { peerId: BOX, appId: APP, ws: WS };

  it('asks for the ticket in the shared workspace and says what it shows', async () => {
    const calls = answer({ ticket: 't', data: 'source' });
    const told = vi.fn();
    const { apiBase, fetcher } = sharedAppSandboxProps(ref, told);
    const res = await fetcher(`${apiBase}/frame-ticket`, { method: 'POST' });
    expect(calls[0]!.url).toContain(`/api/shared/${BOX}/apps/${APP}/frame-ticket?from=${WS}`);
    expect(await res.json()).toEqual({ ticket: 't', data: 'source' });
    expect(told).toHaveBeenCalledWith({ data: 'source' });
  });

  it('says why it did not start', async () => {
    answer({ error: 'The linked box did not answer.' }, 409);
    const told = vi.fn();
    const { apiBase, fetcher } = sharedAppSandboxProps(ref, told);
    await fetcher(`${apiBase}/frame-ticket`, { method: 'POST' });
    expect(told).toHaveBeenCalledWith({ error: 'The linked box did not answer.' });
  });

  it('has no tools: the call never leaves', async () => {
    const calls = answer({});
    const { apiBase, fetcher } = sharedAppSandboxProps(ref, () => {});
    const res = await fetcher(`${apiBase}/tool-broker`, { method: 'POST', body: '{}' });
    expect(await res.json()).toMatchObject({ ok: false });
    expect(calls).toEqual([]);
  });
});
