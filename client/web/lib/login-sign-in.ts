/**
 * A login's own sign-in on Settings > Users: its company sign-in (SSO) link
 * and its email (the brain's rules: mantle docs/guide/05-admin/07-logins.md).
 *
 * - GET /api/users/oidc (`OidcAdminSummaryDTO`): the mode, the label, and
 *   each active login's link and outside mark. Mode off, or a box a release
 *   behind (404): no company sign-in part.
 * - DELETE /api/users/:id/oidc: removes the link and ends the login's
 *   sessions. In required mode the person signs in with their password and
 *   must link again. 409 when the login has no password.
 * - PATCH /api/users/:id/oidc `{ outside }`: the outside mark. The brain
 *   refuses it on yourself, the original account, an Admin user, a linked
 *   login, and when the operator turns marks off; clearing it is always
 *   allowed (in required mode the login's password sessions end).
 * - PATCH /api/users/:id/email `{ email }`: `{ ok, email, oldEmail, scim }`.
 *   No session ends; the link stays. 400 not an email, 409 the same, taken
 *   or a former client's, 403 a System user's.
 *
 * Pure, pinned by login-sign-in.test.ts.
 */
import type { OidcAdminSummaryDTO } from '@mantle/client-types';

export type OidcSummaryOn = Exclude<OidcAdminSummaryDTO, { mode: 'off' }>;
export type OidcLoginLink = OidcSummaryOn['logins'][number];

/** PATCH /api/users/:id/email's answer. */
export type EmailChanged = { ok: true; email: string; oldEmail: string; scim: boolean };

/** The summary when company sign-in is on, else null. */
export function summaryOn(s: OidcAdminSummaryDTO | null | undefined): OidcSummaryOn | null {
  return s && s.mode !== 'off' ? s : null;
}

/** Whether the Outside person switch is shown for this login: the mark is
 *  allowed and the brain would take it, or it is set and may be cleared. */
export function outsideSwitchShown(s: OidcSummaryOn, l: OidcLoginLink, isSelf: boolean): boolean {
  if (l.outside) return true;
  return s.outsideAllowed && !l.owner && !l.admin && !l.linked && !isSelf;
}

/** What the Remove link confirm says. */
export function removeLinkText(s: OidcSummaryOn, email: string, isSelf = false): string {
  if (isSelf) {
    const then =
      s.mode === 'required'
        ? 'Company sign-in is required on this box, so you must sign in with your password and link again.'
        : 'You sign in with your password until you link again.';
    return `This removes the link between your login and your ${s.label} account, and ends your sessions on every device, this one too. ${then}`;
  }
  const then =
    s.mode === 'required'
      ? 'Company sign-in is required on this box, so they must sign in with their password and link again.'
      : 'They sign in with their password until they link again.';
  return `This removes the link between ${email} and their ${s.label} account, and ends their sessions on every device. ${then}`;
}

/** One line on a login that is not linked. */
export function notLinkedText(s: OidcSummaryOn, l: OidcLoginLink): string {
  if (l.owner) return 'Not linked. The original account always keeps its password.';
  if (l.outside && s.outsideAllowed && !l.admin) {
    return 'Not linked. An outside person: they keep their password.';
  }
  return s.mode === 'required'
    ? 'Not linked. They sign in with their password once, then must link.'
    : 'Not linked. They can link it in Settings > Profile.';
}

/** The new email as the brain stores it (trimmed, lower case), or the
 *  problem to show. The brain checks it again. */
export function emailProblem(raw: string, current: string): string | null {
  const v = raw.trim().toLowerCase();
  if (!v) return 'Enter the new email.';
  if (v.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
    return 'Enter a valid email address.';
  }
  if (v === current) return 'That is already the email of this login.';
  return null;
}

/** The toast after a change. */
export function emailChangedText(done: EmailChanged): string {
  return done.scim
    ? `Email changed to ${done.email}. The company directory still has ${done.oldEmail}: change it there too.`
    : `Email changed to ${done.email}`;
}
