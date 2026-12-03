import { build } from 'esbuild';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fillCsp } from './static-host';

/**
 * The box server as it runs: serve.ts bundled the way scripts/build.mjs
 * bundles it, started as its own process on the runtime these tests run on,
 * and asked over real HTTP with a Host header, as the front door asks it.
 */

const MAIN = 'https://brain.example.com';
const ALIAS = 'https://alias.example.com';
const uiDir = fileURLToPath(new URL('../test-fixtures/host-contract/ui/', import.meta.url));
const cspTemplate = readFileSync(join(uiDir, '_mantle/csp.txt'), 'utf8');

let dir: string;
let bundle: string;
const running: ChildProcess[] = [];

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'client-host-serve-'));
  bundle = join(dir, 'server.mjs');
  await build({
    entryPoints: [fileURLToPath(new URL('./serve.ts', import.meta.url))],
    outfile: bundle,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    logLevel: 'silent',
  });
});
afterAll(() => {
  for (const child of running) child.kill();
  rmSync(dir, { recursive: true, force: true });
});

const envFor = (env: Record<string, string>) => ({
  PATH: process.env.PATH ?? '',
  UI_DIR: uiDir,
  HOST: '127.0.0.1',
  PORT: '0',
  ...env,
});

/** Start the server and give the port it took. */
function start(env: Record<string, string>): Promise<number> {
  const child = spawn(process.execPath, [bundle], { env: envFor(env) });
  running.push(child);
  return new Promise((resolve, reject) => {
    let out = '';
    child.stdout.on('data', (chunk: Buffer) => {
      out += chunk.toString();
      const port = /on 127\.0\.0\.1:(\d+) /.exec(out)?.[1];
      if (port) resolve(Number(port));
    });
    child.on('exit', (code) => reject(new Error(`the server stopped (${code}): ${out}`)));
    child.on('error', reject);
  });
}

/** One GET with the Host header a front door would pass on. */
function get(port: number, path: string, headers: Record<string, string>) {
  return new Promise<{ status: number; csp: string | undefined; body: string }>(
    (resolve, reject) => {
      const req = request({ host: '127.0.0.1', port, path, headers }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (body += chunk));
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 0,
            csp: res.headers['content-security-policy'] as string | undefined,
            body,
          }),
        );
      });
      req.on('error', reject);
      req.end();
    },
  );
}

const envOf = (body: string) =>
  JSON.parse(body.replace(/^window\.__MANTLE_ENV__ = /, '').replace(/;$/, '')) as {
    apiBase: string;
    serverOrigin: string;
  };

describe('the box server on two names', () => {
  let port: number;
  beforeAll(async () => {
    port = await start({
      MANTLE_SERVER_ORIGIN: MAIN,
      // Spaces, a trailing slash and an empty entry: all read as the list.
      MANTLE_SERVER_ORIGIN_ALIASES: ` ${ALIAS}/ , http://alias.localhost:3000,`,
    });
  });

  it('answers env.js and the CSP with the name the page is on, when listed', async () => {
    for (const headers of [
      { host: 'alias.example.com' },
      { host: 'client-web:3000', 'x-forwarded-host': 'alias.example.com' },
    ] as Record<string, string>[]) {
      const env = await get(port, '/env.js', headers);
      expect(env.status).toBe(200);
      expect(envOf(env.body)).toMatchObject({ apiBase: ALIAS, serverOrigin: ALIAS });
      expect((await get(port, '/login', headers)).csp).toBe(fillCsp(cspTemplate, ALIAS));
    }
    const local = await get(port, '/env.js', { host: 'alias.localhost:3000' });
    expect(envOf(local.body).apiBase).toBe('http://alias.localhost:3000');
  });

  it('answers every other host with the main origin', async () => {
    for (const host of [
      'brain.example.com',
      'evil.example.net',
      `127.0.0.1:${port}`,
      'alias.example.com.evil.example.net',
      'alias.localhost',
    ]) {
      const env = await get(port, '/env.js', { host });
      expect(env.status).toBe(200);
      expect(envOf(env.body)).toMatchObject({ apiBase: MAIN, serverOrigin: MAIN });
      expect((await get(port, '/login', { host })).csp).toBe(fillCsp(cspTemplate, MAIN));
    }
  });

  it('answers a host header that is no host with the main origin, and no error', async () => {
    for (const sent of [
      'evil.example.net; script-src *',
      'alias.example.com evil.example.net',
      'evil.example.net/"};alert(1);//',
      '*',
    ]) {
      const headers = { host: 'alias.example.com', 'x-forwarded-host': sent };
      const env = await get(port, '/env.js', headers);
      expect(env.status, sent).toBe(200);
      expect(env.body).not.toContain('evil');
      expect(envOf(env.body)).toMatchObject({ apiBase: MAIN, serverOrigin: MAIN });
      expect((await get(port, '/login', headers)).csp).toBe(fillCsp(cspTemplate, MAIN));
    }
  });
});

describe('a setting that is no bare origin', () => {
  const stops = (env: Record<string, string>) =>
    spawnSync(process.execPath, [bundle], { env: envFor(env), encoding: 'utf8', timeout: 20_000 });

  it('stops the server for a bad MANTLE_SERVER_ORIGIN', () => {
    for (const origin of ['https://*.example.com', 'https://brain.example.com /']) {
      const r = stops({ MANTLE_SERVER_ORIGIN: origin });
      expect(r.status, origin).toBe(1);
      expect(r.stderr).toContain('MANTLE_SERVER_ORIGIN must be a bare http(s) origin');
    }
  });

  it('stops the server the same way for one bad entry in the list of aliases', () => {
    for (const list of [
      'alias.example.com',
      'https://alias.example.com/path',
      'https://*.example.com',
      `${ALIAS},https://other.example.com;script-src *`,
      `${ALIAS} https://other.example.com`,
      `${ALIAS},ftp://other.example.com`,
      `${ALIAS} /`,
    ]) {
      const r = stops({ MANTLE_SERVER_ORIGIN: MAIN, MANTLE_SERVER_ORIGIN_ALIASES: list });
      expect(r.status, list).toBe(1);
      expect(r.stderr).toContain('MANTLE_SERVER_ORIGIN_ALIASES must be a bare http(s) origin');
    }
  });
});
