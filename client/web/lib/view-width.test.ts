import { describe, expect, it } from 'vitest';
import { parseViewWidth, viewWidthKey } from './view-width';

describe('the width of a view', () => {
  it('is kept per view and per login, and not before the login is known', () => {
    expect(viewWidthKey('kb', 'u1')).toBe('kb:width:u1');
    expect(viewWidthKey('apps', 'u1')).not.toBe(viewWidthKey('kb', 'u1'));
    expect(viewWidthKey('kb', null)).toBeNull();
  });

  it('takes only a width it knows', () => {
    expect(parseViewWidth('full')).toBe('full');
    expect(parseViewWidth('wide')).toBeNull();
  });
});
