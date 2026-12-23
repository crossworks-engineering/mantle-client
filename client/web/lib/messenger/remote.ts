/**
 * A chat with a person on another box of the company (the Switchboard, brain
 * docs/switchboard.md), the pure half. The other person is a participant and
 * an author of kind `remote`, with the id `<box>/<login>` and their box's
 * name; my own line says how far it got. The shapes are read here only,
 * until the contract pin moves past them.
 */

/** Whether a participant, an author or a directory entry is on another box. */
export const isRemote = (kind: string): boolean => kind === 'remote';

/** The name of the box a person is on, or null for a person of this box. */
export function boxOf(p: { kind: string; site?: unknown } | null | undefined): string | null {
  return p && isRemote(p.kind) && typeof p.site === 'string' ? p.site : null;
}

/** The box of the other person of a chat, or null when both are here. */
export const boxOfChat = (row: {
  participants: readonly { kind: string; site?: unknown }[];
}): string | null => boxOf(row.participants.find((p) => isRemote(p.kind)));

export type Delivery = 'sending' | 'sent' | 'delivered' | 'failed';

/** How far my line to another box got, in words; null on any other line. */
export function deliveryOf(message: object): { state: Delivery; label: string } | null {
  const { delivery, deliveryError } = message as { delivery?: unknown; deliveryError?: unknown };
  switch (delivery) {
    case 'sending':
      return { state: delivery, label: 'Sending' };
    case 'sent':
      return { state: delivery, label: 'Sent' };
    case 'delivered':
      return { state: delivery, label: 'Delivered' };
    case 'failed':
      return {
        state: delivery,
        label:
          typeof deliveryError === 'string' && deliveryError
            ? `Not delivered. ${deliveryError}`
            : 'Not delivered',
      };
    default:
      return null;
  }
}
