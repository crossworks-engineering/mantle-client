/**
 * A login's own sign-in on the in-memory brain, in the brain's shapes and
 * refusals (mantle docs/guide/05-admin/07-logins.md): the company sign-in
 * summary (GET /api/users/oidc), Remove link (DELETE /api/users/:id/oidc),
 * the outside mark (PATCH /api/users/:id/oidc) and Change email (PATCH
 * /api/users/:id/email), and GET /api/users/scim. A spec sets `mode`, the
 * links and the marks, as a box would hold them.
 */
export type MockLink = { linkedAt: string; lastUsedAt: string | null };

export type MockLoginSignIn = {
  mode: 'off' | 'optional' | 'required';
  label: string;
  outsideAllowed: boolean;
  /** The company sign-in link by login id. */
  links: Record<string, MockLink>;
  /** Logins marked outside. */
  outside: Set<string>;
  /** Logins with no password (Remove link is refused). */
  noPassword: Set<string>;
  /** A login's email as changed here, by login id. */
  emails: Record<string, string>;
  /** SCIM on (GET /api/users/scim), and the logins it manages. */
  scimOn: boolean;
  scimManaged: Set<string>;
  /** Every write, in order: `DELETE oidc <id>`, `PATCH oidc <id> <bool>`,
   *  `PATCH email <id> <email>`. */
  writes: string[];
};

export const newMockLoginSignIn = (): MockLoginSignIn => ({
  mode: 'off',
  label: 'Contoso',
  outsideAllowed: true,
  links: {},
  outside: new Set(),
  noPassword: new Set(),
  emails: {},
  scimOn: false,
  scimManaged: new Set(),
  writes: [],
});

type Login = { loginId: string; email: string; name: string; owner: boolean; admin: boolean };
type Answer = { status: number; body: unknown };

const ID = '([0-9a-f-]{36})';

/** The brain's answer, or null when the path is not one of these. */
export function loginSignInAnswer(
  s: MockLoginSignIn,
  logins: Login[],
  actingId: string,
  path: string,
  method: string,
  body: Record<string, unknown>,
): Answer | null {
  const emailOf = (l: Login) => s.emails[l.loginId] ?? l.email;
  if (path === '/api/users/scim' && method === 'GET') {
    return { status: 200, body: s.scimOn ? { on: true, url: 'https://x/scim/v2' } : { on: false } };
  }
  if (path === '/api/users/oidc' && method === 'GET') {
    if (s.mode === 'off') return { status: 200, body: { mode: 'off' } };
    const rows = logins.map((l) => ({
      loginId: l.loginId,
      email: emailOf(l),
      displayName: l.name,
      owner: l.owner,
      admin: l.admin,
      outside: s.outside.has(l.loginId),
      linked: !!s.links[l.loginId],
      linkedAt: s.links[l.loginId]?.linkedAt ?? null,
      lastUsedAt: s.links[l.loginId]?.lastUsedAt ?? null,
    }));
    return {
      status: 200,
      body: {
        mode: s.mode,
        label: s.label,
        outsideAllowed: s.outsideAllowed,
        counts: {
          active: rows.length,
          linked: rows.filter((r) => r.linked).length,
          unlinked: rows.filter((r) => !r.linked && !r.owner && !r.outside).length,
          outside: rows.filter((r) => !r.linked && r.outside).length,
        },
        logins: rows,
      },
    };
  }
  const oidc = new RegExp(`^/api/users/${ID}/oidc$`).exec(path);
  if (oidc) {
    if (s.mode === 'off') return { status: 404, body: { error: 'Not found.' } };
    const id = oidc[1]!;
    const login = logins.find((l) => l.loginId === id);
    if (!login) return { status: 404, body: { error: 'User not found.' } };
    if (method === 'DELETE') {
      if (s.noPassword.has(id)) {
        return {
          status: 409,
          body: { error: 'This user has no password. Set one before you remove the link.' },
        };
      }
      const removed = !!s.links[id];
      delete s.links[id];
      s.writes.push(`DELETE oidc ${id}`);
      return { status: 200, body: { ok: true, unlinked: removed } };
    }
    if (method === 'PATCH') {
      const outside = body.outside;
      if (typeof outside !== 'boolean') {
        return { status: 400, body: { error: 'Send { outside: true or false }.' } };
      }
      if (outside && (id === actingId || login.owner || login.admin || s.links[id])) {
        return { status: 409, body: { error: 'Refused by the brain.' } };
      }
      if (outside) s.outside.add(id);
      else s.outside.delete(id);
      s.writes.push(`PATCH oidc ${id} ${outside}`);
      return { status: 200, body: { ok: true, outside } };
    }
  }
  const email = new RegExp(`^/api/users/${ID}/email$`).exec(path);
  if (email && method === 'PATCH') {
    const id = email[1]!;
    const login = logins.find((l) => l.loginId === id);
    if (!login) return { status: 404, body: { error: 'User not found.' } };
    const next = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) {
      return { status: 400, body: { error: 'Enter a valid email address.' } };
    }
    const old = emailOf(login);
    if (next === old) {
      return { status: 409, body: { error: 'That is already the email of this login.' } };
    }
    if (logins.some((l) => l.loginId !== id && emailOf(l).toLowerCase() === next)) {
      return { status: 409, body: { error: 'Another login already uses that email.' } };
    }
    s.emails[id] = next;
    s.writes.push(`PATCH email ${id} ${next}`);
    return {
      status: 200,
      body: { ok: true, email: next, oldEmail: old, scim: s.scimManaged.has(id) },
    };
  }
  return null;
}
