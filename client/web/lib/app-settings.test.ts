import { describe, expect, it } from 'vitest';
import type { AppDetail } from '@mantle/client-types';
import { hasAppSettings } from './app-settings';

const app = (extra: Record<string, unknown>) =>
  ({ audience: 'admin', ...extra }) as unknown as AppDetail;

describe('hasAppSettings', () => {
  it('is false for an app that carries none of the flags', () => {
    expect(hasAppSettings(app({}))).toBe(false);
  });

  it('is true for Informational (contract 35), at any level; MCP access lives in the panel', () => {
    expect(hasAppSettings(app({ dataReadOnly: false }))).toBe(true);
    expect(hasAppSettings(app({ audience: 'team', dataReadOnly: true }))).toBe(true);
    expect(hasAppSettings(app({ mcpAccess: true }))).toBe(false);
  });

  it('is false for a login that is not an Admin user (W6b fix round: 403 admin-only)', () => {
    expect(hasAppSettings(app({ dataReadOnly: false }), false)).toBe(false);
    expect(hasAppSettings(app({ authorLevel: 'team' }), false)).toBe(false);
    expect(hasAppSettings(app({ dataReadOnly: false }), true)).toBe(true);
  });

  it('is true when Trust its tools has something to say', () => {
    expect(hasAppSettings(app({ authorLevel: 'team', authorCeilingSeen: true }))).toBe(true);
    expect(hasAppSettings(app({ authorLevel: 'admin', authorCeilingSeen: true }))).toBe(true);
  });
});
