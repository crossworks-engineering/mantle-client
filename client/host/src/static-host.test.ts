import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  appearanceCache,
  bareOrigin,
  createStaticHost,
  fillCsp,
  originOf,
  placeholderPath,
  plainHost,
  requestHost,
  UI_ORIGIN,
  type HostManifest,
} from './static-host';

const MANIFEST: HostManifest = {
  placeholder: '_',
  routes: ['/docs/[collection]', '/docs/[collection]/[...slug]', '/nodes/[id]', '/notes/[id]'],
  noReferrer: ['/client-signin', '/invite'],
};

describe('placeholderPath', () => {
  const map = (path: string) => placeholderPath(path.split('/').filter(Boolean), MANIFEST);

  it('maps a dynamic segment to the placeholder', () => {
    expect(map('/notes/abc123')).toBe('/notes/_');
  });

  it('keeps a page below a dynamic folder', () => {
    expect(map('/nodes/abc/history')).toBe('/nodes/_/history');
  });

  it('maps a catch-all to one placeholder, preferring the longer route', () => {
    expect(map('/docs/handbook/guide/intro')).toBe('/docs/_/_');
  });

  it("maps Next's data files like their page", () => {
    expect(map('/notes/abc.txt')).toBe('/notes/_.txt');
    expect(map('/notes/abc/__next._tree.txt')).toBe('/notes/_/__next._tree.txt');
    expect(map('/nodes/abc/history.txt')).toBe('/nodes/_/history.txt');
  });

  it('maps nothing for a path outside every route', () => {
    expect(map('/tasks/abc')).toBeNull();
    expect(map('/notes')).toBeNull();
  });
});

describe('fillCsp', () => {
  it('names the brain and its websocket twin', () => {
    expect(fillCsp("connect-src 'self' {brain} {brain_ws}\n", 'https://b.example')).toBe(
      "connect-src 'self' https://b.example wss://b.example",
    );
    expect(fillCsp('{brain_ws}', 'http://127.0.0.1:9')).toBe('ws://127.0.0.1:9');
    expect(fillCsp('{brain}', 'https://$&.example')).toBe('https://$&.example');
  });
});

describe('originOf', () => {
  it('gives the origin, and null for no origin at all', () => {
    expect(originOf(`${UI_ORIGIN}/notes/x`)).toBe(UI_ORIGIN);
    expect(originOf('https://b.example:8443/a')).toBe('https://b.example:8443');
    expect(originOf('about:blank')).toBeNull();
    expect(originOf('not a url')).toBeNull();
  });
});

describe('createStaticHost', () => {
  let dir: string;
  const put = (rel: string, body: string) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), body);
  };
  const host = (appearance: unknown = { siteName: 'Acme' }) =>
    createStaticHost({
      uiDir: dir,
      brainOrigin: 'https://b.example',
      appearance: async () => appearance,
    });
  const get = (path: string, h = host()) => h(new Request(`${UI_ORIGIN}${path}`));

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'static-host-'));
    put('_mantle/routes.json', JSON.stringify(MANIFEST));
    put('_mantle/csp.txt', "default-src 'self'; connect-src 'self' {brain} {brain_ws}\n");
    put('index.html', 'home');
    put('login.html', 'login');
    put('invite.html', 'invite');
    put('Shout.HTML', 'shout');
    put('notes/_.html', 'note page');
    put('notes/_.txt', 'note data');
    put('404.html', 'not here');
    put('_next/static/chunks/a.js', 'js');
    put('_next/static/media/hashed.woff2', 'wOF2 hashed');
    put('fonts/library/face.woff2', 'wOF2 one');
    put('brand/mark.svg', '<svg/>');
    writeFileSync(join(dirname(dir), 'secret.txt'), 'outside');
  });
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(join(dirname(dir), 'secret.txt'), { force: true });
  });

  it('serves a page, its .html, and the index', async () => {
    expect(await (await get('/login')).text()).toBe('login');
    expect(await (await get('/')).text()).toBe('home');
  });

  it('serves the placeholder page for any id, with a 200', async () => {
    const res = await get('/notes/abc123?x=1');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('note page');
    expect(await (await get('/notes/abc123.txt')).text()).toBe('note data');
  });

  it('sends the CSP for this brain on HTML, and no-referrer on link-code pages', async () => {
    const page = await get('/login');
    expect(page.headers.get('content-security-policy')).toBe(
      "default-src 'self'; connect-src 'self' https://b.example wss://b.example",
    );
    expect(page.headers.get('referrer-policy')).toBeNull();
    expect((await get('/invite')).headers.get('referrer-policy')).toBe('no-referrer');
    for (const path of ['/%69nvite?code=1', '//invite?code=1', '/invite.html?code=1']) {
      expect((await get(path)).headers.get('referrer-policy'), path).toBe('no-referrer');
    }
  });

  it('sends nosniff on every answer, env.js and a miss included', async () => {
    for (const path of ['/login', '/_next/static/chunks/a.js', '/env.js', '/no/such/page']) {
      expect((await get(path)).headers.get('x-content-type-options'), path).toBe('nosniff');
    }
  });

  it('revalidates a font with a fixed URL by the hash of its bytes', async () => {
    const path = '/fonts/library/face.woff2';
    const first = await get(path);
    expect(first.status).toBe(200);
    expect(await first.text()).toBe('wOF2 one');
    expect(first.headers.get('cache-control')).toBe('no-cache');
    const etag = first.headers.get('etag');
    expect(etag).toMatch(/^"[\w-]{27}"$/);

    const h = host();
    for (const asked of [etag!, `W/${etag}`]) {
      const again = await h(
        new Request(`${UI_ORIGIN}${path}`, { headers: { 'if-none-match': asked } }),
      );
      expect(again.status, asked).toBe(304);
      expect(await again.text()).toBe('');
      expect(again.headers.get('etag')).toBe(etag);
      expect(again.headers.get('cache-control')).toBe('no-cache');
      expect(again.headers.get('x-content-type-options')).toBe('nosniff');
    }
    const other = await h(
      new Request(`${UI_ORIGIN}${path}`, { headers: { 'if-none-match': '"another"' } }),
    );
    expect(other.status).toBe(200);
    expect(await other.text()).toBe('wOF2 one');

    // A changed face has a new tag, and the old tag gets the new bytes.
    put('fonts/library/face.woff2', 'wOF2 two, longer');
    const changed = await h(
      new Request(`${UI_ORIGIN}${path}`, { headers: { 'if-none-match': etag! } }),
    );
    expect(changed.status).toBe(200);
    expect(await changed.text()).toBe('wOF2 two, longer');
    expect(changed.headers.get('etag')).not.toBe(etag);
    put('fonts/library/face.woff2', 'wOF2 one');
  });

  it('gives no validator to a hashed font, a page or another asset', async () => {
    const hashed = await get('/_next/static/media/hashed.woff2');
    expect(hashed.headers.get('cache-control')).toMatch(/immutable/);
    expect(hashed.headers.get('etag')).toBeNull();
    for (const path of ['/login', '/brand/mark.svg', '/notes/abc123.txt', '/no/such/page']) {
      expect((await get(path)).headers.get('etag'), path).toBeNull();
    }
  });

  it('caches hashed assets for good, and HTML not at all', async () => {
    expect((await get('/_next/static/chunks/a.js')).headers.get('cache-control')).toMatch(
      /immutable/,
    );
    expect((await get('/login')).headers.get('cache-control')).toBe('no-cache');
  });

  it('answers env.js with this brain and its appearance, never cached', async () => {
    const res = await get('/env.js');
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.text();
    const env = JSON.parse(body.replace(/^window\.__MANTLE_ENV__ = /, '').replace(/;$/, ''));
    expect(env).toMatchObject({
      apiBase: 'https://b.example',
      serverOrigin: 'https://b.example',
      appearance: { siteName: 'Acme' },
    });
  });

  it('still answers env.js when the appearance fails, with none', async () => {
    const failing = createStaticHost({
      uiDir: dir,
      brainOrigin: 'https://b.example',
      appearance: () => Promise.reject(new Error('down')),
    });
    expect(await (await get('/env.js', failing)).text()).toContain('"appearance":null');
  });

  describe('on a box with a second name', () => {
    const MAIN = 'https://brain.example.com';
    const ALIAS = 'https://alias.example.com';
    const twoNames = () =>
      createStaticHost({
        uiDir: dir,
        brainOrigin: MAIN,
        aliasOrigins: [ALIAS, 'http://alias.example.com:8080'],
        appearance: async () => ({ siteName: 'Acme' }),
      });
    const on = (headers: Record<string, string>, path: string, h = twoNames()) =>
      h(new Request(`http://client.internal${path}`, { headers }));
    const envOf = async (res: Response) =>
      JSON.parse((await res.text()).replace(/^window\.__MANTLE_ENV__ = /, '').replace(/;$/, ''));
    const CSP = (origin: string) =>
      `default-src 'self'; connect-src 'self' ${origin} ${origin.replace(/^http/, 'ws')}`;

    it('gives a page on a listed name that name, in env.js and in the CSP', async () => {
      for (const headers of [
        { host: 'alias.example.com' },
        { 'x-forwarded-host': 'alias.example.com' },
        // The proxy's word first, as the brain reads it.
        { 'x-forwarded-host': 'alias.example.com', host: 'client-web:3000' },
        { host: 'ALIAS.example.com' },
        { 'x-forwarded-host': 'alias.example.com, inner.example.com' },
      ] as Record<string, string>[]) {
        const env = await envOf(await on(headers, '/env.js'));
        expect(env).toMatchObject({ apiBase: ALIAS, serverOrigin: ALIAS });
        expect((await on(headers, '/login')).headers.get('content-security-policy')).toBe(
          CSP(ALIAS),
        );
      }
    });

    it('tells two listed names on one host apart by the port', async () => {
      const env = await envOf(await on({ host: 'alias.example.com:8080' }, '/env.js'));
      expect(env.apiBase).toBe('http://alias.example.com:8080');
    });

    it('gives every other host the main origin', async () => {
      for (const headers of [
        {},
        { host: 'brain.example.com' },
        { host: 'evil.example.net' },
        { host: 'client-web:3000' },
        { host: '127.0.0.1:3000' },
        // Near a listed name, but not it.
        { host: 'alias.example.com.' },
        { host: 'alias.example.com:444' },
        { host: 'x.alias.example.com' },
        { host: 'alias.example.com.evil.example.net' },
        { 'x-forwarded-host': 'evil.example.net', host: 'alias.example.com' },
      ] as Record<string, string>[]) {
        const env = await envOf(await on(headers, '/env.js'));
        expect(env).toMatchObject({ apiBase: MAIN, serverOrigin: MAIN });
        expect((await on(headers, '/login')).headers.get('content-security-policy')).toBe(
          CSP(MAIN),
        );
      }
    });

    it('never puts a host header into env.js or the CSP as written', async () => {
      for (const sent of [
        'evil.example.net; script-src *',
        'evil.example.net/"};alert(1);//',
        '*',
        "alias.example.com 'unsafe-eval'",
        'alias.example.com@evil.example.net',
      ]) {
        const h = twoNames();
        const headers = { 'x-forwarded-host': sent };
        const env = await (await on(headers, '/env.js', h)).text();
        expect(env).not.toContain('evil');
        expect(env).not.toContain('alert');
        expect(await envOf(await on(headers, '/env.js', h))).toMatchObject({ apiBase: MAIN });
        expect((await on(headers, '/login', h)).headers.get('content-security-policy')).toBe(
          CSP(MAIN),
        );
      }
    });

    it('hands every name the same appearance', async () => {
      const h = twoNames();
      const main = await envOf(await on({ host: 'brain.example.com' }, '/env.js', h));
      const alias = await envOf(await on({ host: 'alias.example.com' }, '/env.js', h));
      expect(main.appearance).toEqual({ siteName: 'Acme' });
      expect(alias.appearance).toEqual({ siteName: 'Acme' });
    });

    it('with no list, answers every host as before', async () => {
      const env = await envOf(await get('/env.js', host()));
      expect(env.apiBase).toBe('https://b.example');
      const res = await host()(
        new Request('http://client.internal/env.js', { headers: { host: 'alias.example.com' } }),
      );
      expect((await envOf(res)).apiBase).toBe('https://b.example');
    });

    it('drops a listed entry that is no bare origin', async () => {
      const h = createStaticHost({
        uiDir: dir,
        brainOrigin: MAIN,
        aliasOrigins: ['https://*.example.com', 'https://alias.example.com/path', 'alias'],
        appearance: async () => null,
      });
      const env = await envOf(await on({ host: 'alias.example.com' }, '/env.js', h));
      expect(env.apiBase).toBe(MAIN);
    });
  });

  it('gives a missing page the 404 page, and a missing asset a bare 404', async () => {
    const page = await get('/no-such-page');
    expect(page.status).toBe(404);
    expect(await page.text()).toBe('not here');
    const asset = await get('/_next/static/chunks/missing.js');
    expect(asset.status).toBe(404);
    expect(await asset.text()).toBe('Not found');
  });

  it('types a file by its extension in any case: an upper-case .HTML is HTML, with its CSP', async () => {
    const res = await get('/Shout.HTML');
    expect(await res.text()).toBe('shout');
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(res.headers.get('content-security-policy')).toContain('https://b.example');
  });

  it('finds no file by a name Windows reads as another one', async () => {
    for (const path of [
      '/invite.html.',
      '/invite.html%20',
      '/invite.html::$DATA',
      '/invite.',
      '/%C4%B1nv%C4%B1te',
    ]) {
      const res = await get(path);
      expect(res.status, path).toBe(404);
      expect(await res.text(), path).not.toBe('invite');
    }
  });

  it('still maps a route value holding a colon or a trailing dot to its page', async () => {
    expect(await (await get('/notes/turn:abc')).text()).toBe('note page');
    expect(await (await get('/notes/v1.')).text()).toBe('note page');
    expect(await (await get('/notes/%C3%BC')).text()).toBe('note page');
  });

  it('never serves a file outside the UI tree', async () => {
    for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/notes/..%2F..%2Fsecret.txt']) {
      expect(await (await get(path)).text(), path).not.toBe('outside');
    }
  });
});

describe('appearanceCache', () => {
  const json = (value: unknown) => new Response(JSON.stringify(value));

  it('caches a success for 30 s and a failure for 5 s, keeping the last good value', async () => {
    let t = 0;
    let calls = 0;
    let fail = false;
    const cached = appearanceCache(
      async () => {
        calls++;
        if (fail) throw new Error('down');
        return json({ siteName: `v${calls}` });
      },
      () => t,
    );
    expect(await cached('https://b.example')).toEqual({ siteName: 'v1' });
    t = 29_000;
    expect(await cached('https://b.example')).toEqual({ siteName: 'v1' });
    expect(calls).toBe(1);
    t = 31_000;
    fail = true;
    expect(await cached('https://b.example')).toEqual({ siteName: 'v1' });
    t = 34_000;
    await cached('https://b.example');
    expect(calls).toBe(2);
    t = 37_000;
    fail = false;
    expect(await cached('https://b.example')).toEqual({ siteName: 'v3' });
  });

  it('keeps each brain apart', async () => {
    const cached = appearanceCache(async (url) => json({ from: url }));
    expect(await cached('https://a.example')).toEqual({ from: 'https://a.example/api/appearance' });
    expect(await cached('https://b.example')).toEqual({ from: 'https://b.example/api/appearance' });
  });

  it('asks for no redirect and no cookie', async () => {
    let seen: RequestInit | undefined;
    const cached = appearanceCache(async (_url, init) => {
      seen = init;
      return json({});
    });
    await cached('https://b.example');
    expect(seen).toMatchObject({ redirect: 'error', credentials: 'omit' });
  });

  it('refuses an array, a non-object, a huge body and an error status', async () => {
    for (const res of [
      json([1, 2]),
      json('text'),
      json(null),
      new Response('x'.repeat(70 * 1024)),
      new Response('{}', { status: 500 }),
    ]) {
      expect(await appearanceCache(async () => res)('https://b.example')).toBeNull();
    }
  });

  it('shares one fetch between callers that miss the cache together', async () => {
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const cached = appearanceCache(async () => {
      calls++;
      await gate;
      return json({ siteName: 'once' });
    });
    const all = Promise.all([1, 2, 3].map(() => cached('https://b.example')));
    const other = cached('https://a.example');
    release();
    expect(await all).toEqual([{ siteName: 'once' }, { siteName: 'once' }, { siteName: 'once' }]);
    await other;
    expect(calls).toBe(2);
  });

  it('starts a new fetch once the shared one has failed', async () => {
    let t = 0;
    let calls = 0;
    const cached = appearanceCache(
      async () => {
        calls++;
        throw new Error('down');
      },
      () => t,
    );
    expect(await Promise.all([cached('https://b.example'), cached('https://b.example')])).toEqual([
      null,
      null,
    ]);
    expect(calls).toBe(1);
    t = 6_000;
    await cached('https://b.example');
    expect(calls).toBe(2);
  });

  it('stops reading a body at 64 KB, without waiting for its end', async () => {
    let sent = 0;
    let cancelled = false;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 16 * 1024;
        controller.enqueue(new Uint8Array(16 * 1024).fill(0x20));
      },
      cancel() {
        cancelled = true;
      },
    });
    expect(
      await appearanceCache(async () => new Response(endless))('https://b.example'),
    ).toBeNull();
    expect(cancelled).toBe(true);
    expect(sent).toBeLessThanOrEqual(128 * 1024);
  });

  it('refuses a body whose length is over 64 KB before reading it', async () => {
    let pulled = false;
    const body = new ReadableStream<Uint8Array>(
      {
        pull() {
          pulled = true;
        },
      },
      { highWaterMark: 0 },
    );
    const res = new Response(body, { headers: { 'content-length': String(65 * 1024) } });
    expect(await appearanceCache(async () => res)('https://b.example')).toBeNull();
    expect(pulled).toBe(false);
  });

  it('takes a body of exactly 64 KB', async () => {
    const body = `{"pad":"${'x'.repeat(64 * 1024 - 10)}"}`;
    expect(body.length).toBe(64 * 1024);
    expect(await appearanceCache(async () => new Response(body))('https://b.example')).toEqual({
      pad: 'x'.repeat(64 * 1024 - 10),
    });
  });

  it('ends a body that stalls under the cap at the deadline, and lets it go', async () => {
    let cancelled = false;
    const stalled = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"siteName":'));
      },
      cancel() {
        cancelled = true;
      },
    });
    const cached = appearanceCache(async () => new Response(stalled), Date.now, 50);
    const started = Date.now();
    expect(await cached('https://b.example')).toBeNull();
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(cancelled).toBe(true);
  });

  it('ends every shared caller at the deadline when the fetch ignores its signal', async () => {
    let calls = 0;
    const cached = appearanceCache(
      () => {
        calls++;
        return new Promise<Response>(() => {});
      },
      Date.now,
      50,
    );
    expect(await Promise.all([cached('https://b.example'), cached('https://b.example')])).toEqual([
      null,
      null,
    ]);
    // The failure is cached for 5 s: no second hung read.
    expect(await cached('https://b.example')).toBeNull();
    expect(calls).toBe(1);
  });

  it('never keeps a read that failed before its first await', async () => {
    let t = 0;
    let calls = 0;
    const cached = appearanceCache(
      () => {
        calls++;
        throw new Error('sync');
      },
      () => t,
    );
    expect(await cached('https://b.example')).toBeNull();
    t = 6_000;
    expect(await cached('https://b.example')).toBeNull();
    expect(calls).toBe(2);
  });

  it('never follows a redirect off the brain, with the real fetch', async () => {
    const { createServer } = await import('node:http');
    let reached = false;
    const target = createServer((_req, res) => {
      reached = true;
      res.end('{"siteName":"lan"}');
    });
    await new Promise<void>((r) => target.listen(0, '127.0.0.1', r));
    const targetPort = (target.address() as { port: number }).port;
    const brain = createServer((_req, res) => {
      res.writeHead(302, { location: `http://127.0.0.1:${targetPort}/x.json` }).end();
    });
    await new Promise<void>((r) => brain.listen(0, '127.0.0.1', r));
    const brainPort = (brain.address() as { port: number }).port;
    try {
      expect(await appearanceCache(fetch)(`http://127.0.0.1:${brainPort}`)).toBeNull();
      expect(reached).toBe(false);
    } finally {
      brain.close();
      target.close();
    }
  });
});

describe('plainHost', () => {
  it('takes names, IPv4 and bracketed IPv6', () => {
    for (const u of ['https://b.example', 'http://127.0.0.1:3000', 'http://[::1]:3000']) {
      expect(plainHost(new URL(u)), u).toBe(true);
    }
  });

  it('refuses a wildcard, a semicolon or a comma in the host', () => {
    for (const u of ['https://*', 'https://*.x.com', 'https://a;b.com', 'https://a,b.com']) {
      expect(plainHost(new URL(u)), u).toBe(false);
    }
  });
});

describe('bareOrigin', () => {
  it('takes a bare http(s) origin, in its normal form', () => {
    expect(bareOrigin('https://brain.example.com')).toBe('https://brain.example.com');
    expect(bareOrigin('https://Brain.Example.com/')).toBe('https://brain.example.com');
    expect(bareOrigin('http://127.0.0.1:3000')).toBe('http://127.0.0.1:3000');
    expect(bareOrigin('https://brain.example.com:443')).toBe('https://brain.example.com');
    expect(bareOrigin('http://[::1]:3000')).toBe('http://[::1]:3000');
  });

  it('refuses anything else', () => {
    for (const bad of [
      '',
      'alias.example.com',
      'ftp://alias.example.com',
      'https://alias.example.com/path',
      'https://alias.example.com?x=1',
      'https://alias.example.com#x',
      'https://user:pw@alias.example.com',
      'https://*.example.com',
      'https://*',
      "https://alias.example.com;script-src 'unsafe-eval'",
      'https://alias.example.com https://b.example.com',
      ' https://alias.example.com',
      'https://alias.example.com ',
      'https://alias.example.com /',
      'https://a.example.com,https://b.example.com',
      'javascript:alert(1)',
    ]) {
      expect(bareOrigin(bad), bad).toBeNull();
    }
  });
});

describe('requestHost', () => {
  it('reads the forwarded host first, then the host, lower-cased', () => {
    expect(requestHost(null, 'Alias.Example.com')).toBe('alias.example.com');
    expect(requestHost('alias.example.com', 'client-web:3000')).toBe('alias.example.com');
    expect(requestHost('a.example.com, b.example.com', null)).toBe('a.example.com');
    expect(requestHost(undefined, 'alias.example.com:8443')).toBe('alias.example.com:8443');
    expect(requestHost('', '[::1]:3000')).toBe('[::1]:3000');
  });

  it('gives nothing for no host, or one that is no plain host', () => {
    expect(requestHost(null, null)).toBe('');
    expect(requestHost(undefined, undefined)).toBe('');
    for (const bad of ['a b', 'a.example.com/x', 'a;b', '*', 'a@b', '"a"', "a'b", 'a\\b']) {
      expect(requestHost(bad, null), bad).toBe('');
      expect(requestHost(null, bad), bad).toBe('');
    }
  });
});
