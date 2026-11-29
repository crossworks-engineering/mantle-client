import { describe, expect, it } from 'vitest';
import { NAV_GROUPS } from '@mantle/web-ui/layout/nav-items';
import { CHATS_HREF } from './nav';

describe('the Chats nav entry', () => {
  it('is in the shared list, right after Home', () => {
    const work = NAV_GROUPS.find((g) => g.label === 'Workspace')!;
    const at = work.items.findIndex((i) => i.href === CHATS_HREF);
    expect(at).toBeGreaterThan(-1);
    expect(work.items[at - 1]?.href).toBe('/');
  });
});
