import { describe, expect, it } from 'vitest';
import type { AppSnapshot } from '@mantle/client-types';
import { whoMadeIt } from './apps-screen';

const row = (over: Partial<AppSnapshot> & { actorName?: string | null }) =>
  ({ actor: 'owner', ...over }) as AppSnapshot & { actorName?: string | null };

describe('whoMadeIt', () => {
  it('names the person when the brain sends one', () => {
    expect(whoMadeIt(row({ actor: 'member', actorName: 'Pat' }))).toBe('by Pat');
    expect(whoMadeIt(row({ actor: 'owner', actorName: 'Sam' }))).toBe('by Sam');
  });

  it('says the way in for the assistant and MCP', () => {
    expect(whoMadeIt(row({ actor: 'mcp', actorName: 'Pat' }))).toBe(
      'by Pat, through an MCP client',
    );
    expect(whoMadeIt(row({ actor: 'agent', actorName: 'Pat' }))).toBe(
      'by Pat, through the assistant',
    );
  });

  it('falls back to the kind of actor (an older brain, or MantleOS itself)', () => {
    expect(whoMadeIt(row({ actor: 'system' }))).toBe('by MantleOS');
    expect(whoMadeIt(row({ actor: 'member', actorName: null }))).toBe('by a team member');
  });
});
