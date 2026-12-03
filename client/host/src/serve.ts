import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appearanceCache, bareOrigin, createStaticHost, requestHost } from './static-host';

/**
 * The box's host of the static owner UI: the client image's whole server.
 *
 * It replaced `next start`. It is the same host the desktop shell uses
 * (static-host.ts), behind a plain node:http server (Bun runs node:http too), and keeps the contract
 * the box already relies on: port 3000, `/env.js` answering 200 (the compose
 * healthcheck fetches it), and the same environment:
 *
 *   MANTLE_SERVER_ORIGIN   the brain's public origin ('' = same-origin)
 *   MANTLE_SERVER_ORIGIN_ALIASES  optional: the box's other names, a comma
 *                          list of bare origins. A page opened on one of them
 *                          gets that origin, so it is same-origin there too.
 *                          Every other host gets MANTLE_SERVER_ORIGIN
 *   MANTLE_APPEARANCE_ORIGIN  optional: where THIS server fetches the brain's
 *                          appearance, such as http://web:3000 on the box's own
 *                          network. Defaults to MANTLE_SERVER_ORIGIN, which
 *                          needs the box to reach its own public address
 *   MANTLE_TURN_STREAMING  passed through to env.js
 *   MANTLE_TOUR            passed through to env.js
 *   PORT, HOST             3000 and 0.0.0.0 by default
 *   UI_DIR                 the static export, by default ./out beside this file
 *
 * scripts/build.mjs bundles it into one dependency-free dist/server.mjs, so
 * the image needs the export and this file and nothing else. The image runs
 * it on Bun (`bun server.mjs`); plain node runs it the same way, which is
 * how the tests and a local check start it.
 */

const here = dirname(fileURLToPath(import.meta.url));
const brainOrigin = originEnv('MANTLE_SERVER_ORIGIN');
const aliasOrigins = originListEnv('MANTLE_SERVER_ORIGIN_ALIASES');
// The host's own fetch, so it keeps the one configured origin on every name.
const appearanceOrigin = originEnv('MANTLE_APPEARANCE_ORIGIN') || brainOrigin;

/** Stops the server: a setting that goes into the CSP is not what it must be. */
function refuse(name: string, raw: string): never {
  console.error(`[client-host] ${name} must be a bare http(s) origin, got ${JSON.stringify(raw)}`);
  process.exit(1);
}

/** An origin from the environment, or '' when unset. The brain origin goes
 *  into the CSP as written, so anything that is not a bare http(s) origin
 *  (a path, a space, a wildcard or `;` in the host) stops the server instead. */
function originEnv(name: string): string {
  const raw = (process.env[name] ?? '').trim().replace(/\/+$/, '');
  if (!raw) return '';
  return bareOrigin(raw) ?? refuse(name, raw);
}

/** A comma list of origins from the environment, each held to the rule of
 *  originEnv: one bad entry stops the server. Empty entries are skipped. */
function originListEnv(name: string): string[] {
  const entries = (process.env[name] ?? '').split(',').map((entry) => entry.trim());
  return entries.filter(Boolean).map((entry) => bareOrigin(entry) ?? refuse(name, entry));
}

const appearanceOf = appearanceCache(fetch);

const host = createStaticHost({
  uiDir: process.env.UI_DIR || join(here, 'out'),
  brainOrigin,
  aliasOrigins,
  // No origin to fetch from: the page wears the fresh-install look and
  // corrects after mount.
  appearance: () => (appearanceOrigin ? appearanceOf(appearanceOrigin) : Promise.resolve(null)),
  turnStreaming: process.env.MANTLE_TURN_STREAMING ?? '',
  tour: process.env.MANTLE_TOUR ?? '',
});

/** Node's request to a fetch Request. The host reads the URL, the tag a
 *  browser sends back for a font it already holds, and the host name the
 *  request came on (which it only looks up in the list of aliases). */
function toRequest(req: IncomingMessage): Request {
  const url = new URL(req.url ?? '/', 'http://client.internal');
  const headers = new Headers();
  const tag = req.headers['if-none-match'];
  if (tag) headers.set('if-none-match', tag);
  const forwarded = req.headers['x-forwarded-host'];
  const cameOn = requestHost(typeof forwarded === 'string' ? forwarded : null, req.headers.host);
  if (cameOn) headers.set('x-forwarded-host', cameOn);
  return new Request(url, { method: req.method === 'HEAD' ? 'HEAD' : 'GET', headers });
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { allow: 'GET, HEAD' }).end();
    return;
  }
  const answer = await host(toRequest(req));
  const headers: Record<string, string> = {};
  answer.headers.forEach((value, key) => (headers[key] = value));
  const body = Buffer.from(await answer.arrayBuffer());
  // A 304 has no body, and must not say the kept copy is 0 bytes long.
  if (answer.status !== 304) headers['content-length'] = String(body.length);
  res.writeHead(answer.status, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}

const server = createServer((req, res) => {
  handle(req, res).catch((err: unknown) => {
    console.error('[client-host]', err);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});

const port = Number(process.env.PORT || 3000);
const hostname = process.env.HOST || '0.0.0.0';
server.listen(port, hostname, () => {
  // The port in use: with PORT=0 the system picks one.
  const at = server.address();
  const bound = at && typeof at === 'object' ? at.port : port;
  const also = aliasOrigins.length ? `, and for ${aliasOrigins.join(', ')} on their own names` : '';
  console.log(
    `[client-host] serving the static UI on ${hostname}:${bound} for ${brainOrigin || 'same-origin'}${also}`,
  );
});

// The container's stop: finish what is in flight, then go.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
