import { describe, expect, it } from 'vitest';
import { BOX_LOGIN_DOMAIN, isBoxLogin, splitBoxLogins } from './box-login';

describe('box logins', () => {
  it('knows a box login by its reserved domain, in any case', () => {
    expect(BOX_LOGIN_DOMAIN).toBe('box.invalid');
    expect(isBoxLogin('box-1234@box.invalid')).toBe(true);
    expect(isBoxLogin('BOX-1234@BOX.INVALID')).toBe(true);
    expect(isBoxLogin('person@example.test')).toBe(false);
    expect(isBoxLogin('person@notbox.invalid')).toBe(false);
    expect(isBoxLogin(null)).toBe(false);
    expect(isBoxLogin(undefined)).toBe(false);
  });

  it('splits a list into people and boxes, keeping the order', () => {
    const list = [
      { email: 'a@example.test' },
      { email: 'box-2@box.invalid' },
      { email: 'b@example.test' },
      { email: 'box-1@box.invalid' },
    ];
    const { people, boxes } = splitBoxLogins(list);
    expect(people.map((u) => u.email)).toEqual(['a@example.test', 'b@example.test']);
    expect(boxes.map((u) => u.email)).toEqual(['box-2@box.invalid', 'box-1@box.invalid']);
  });
});
