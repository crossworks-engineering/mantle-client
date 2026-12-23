import { describe, expect, it } from 'vitest';
import type { MessengerListRow } from './dto';
import { directPeer, presenceLine } from './format';
import { boxOf, deliveryOf } from './remote';

const row = {
  kind: 'direct',
  participants: [
    { kind: 'login', id: 'me', name: 'Ann', admin: false, leftAt: null },
    { kind: 'remote', id: 'box/bob', name: 'Bob', site: 'Plant two', admin: false, leftAt: null },
  ],
} as unknown as MessengerListRow;

describe('a chat with a person on another box', () => {
  it('names their box where a chat here says online or offline', () => {
    const peer = directPeer(row, 'me');
    expect(peer?.name).toBe('Bob');
    expect(boxOf(peer)).toBe('Plant two');
    expect(presenceLine(row, 'me', new Set())).toBe('On Plant two');
  });

  it('gives no box to a person here, nor to an IT desk', () => {
    expect(boxOf({ kind: 'login' })).toBeNull();
    expect(boxOf({ kind: 'desk', site: 'IT' })).toBeNull();
    expect(boxOf(null)).toBeNull();
  });

  it('says how far my line got, and why it did not go', () => {
    expect(deliveryOf({ delivery: 'sent' })).toEqual({ state: 'sent', label: 'Sent' });
    expect(deliveryOf({ delivery: 'delivered' })?.label).toBe('Delivered');
    expect(deliveryOf({ delivery: 'failed', deliveryError: 'The other box left.' })?.label).toBe(
      'Not delivered. The other box left.',
    );
    expect(deliveryOf({ delivery: 'failed', deliveryError: null })?.label).toBe('Not delivered');
  });

  it('leaves every other line to the ticks (an older brain, a chat here)', () => {
    expect(deliveryOf({})).toBeNull();
    expect(deliveryOf({ delivery: null })).toBeNull();
  });
});
