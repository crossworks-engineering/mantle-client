/**
 * A box login: the login a linked box (a peer) acts as on this brain, made
 * with the peer ("a box is a user", owner decision 2026-12-18). The brain
 * gives it an address under a reserved domain that no mail reaches, and a
 * Moderator shares a workspace with the box by adding that login as a user.
 *
 * A copy of @mantle/client-types/box-login (mantle repo): this client pins
 * an older contract package. Keep the two the same, and import the package
 * once the pin holds it.
 */

/** The reserved domain of every box login (RFC 2606 `.invalid`). */
export const BOX_LOGIN_DOMAIN = 'box.invalid';

/** Whether a login address is a box login's. */
export function isBoxLogin(email: string | null | undefined): boolean {
  return typeof email === 'string' && email.toLowerCase().endsWith(`@${BOX_LOGIN_DOMAIN}`);
}

/** The users of a list, split: people first, then the box logins. The order
 *  inside each half is kept. */
export function splitBoxLogins<T extends { email: string }>(
  users: readonly T[],
): { people: T[]; boxes: T[] } {
  const people: T[] = [];
  const boxes: T[] = [];
  for (const u of users) (isBoxLogin(u.email) ? boxes : people).push(u);
  return { people, boxes };
}
