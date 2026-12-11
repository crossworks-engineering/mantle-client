import { describe, expect, it } from 'vitest';
import {
  emailChangedText,
  emailProblem,
  notLinkedText,
  outsideSwitchShown,
  removeLinkText,
  summaryOn,
  type OidcLoginLink,
  type OidcSummaryOn,
} from './login-sign-in';

const summary = (over: Partial<OidcSummaryOn> = {}): OidcSummaryOn => ({
  mode: 'optional',
  label: 'Contoso',
  outsideAllowed: true,
  counts: { active: 1, linked: 0, unlinked: 1, outside: 0 },
  logins: [],
  ...over,
});
const login = (over: Partial<OidcLoginLink> = {}): OidcLoginLink => ({
  loginId: 'a',
  email: 'pat@example.com',
  displayName: null,
  owner: false,
  admin: false,
  outside: false,
  linked: false,
  linkedAt: null,
  lastUsedAt: null,
  ...over,
});

describe('company sign-in on Settings > Users', () => {
  it('is on only when the brain says a mode', () => {
    expect(summaryOn({ mode: 'off' })).toBeNull();
    expect(summaryOn(null)).toBeNull();
    expect(summaryOn(summary())?.label).toBe('Contoso');
  });

  it('shows the outside switch only where the brain would take the mark, or to clear one', () => {
    const s = summary();
    expect(outsideSwitchShown(s, login(), false)).toBe(true);
    expect(outsideSwitchShown(s, login(), true)).toBe(false);
    expect(outsideSwitchShown(s, login({ owner: true }), false)).toBe(false);
    expect(outsideSwitchShown(s, login({ admin: true }), false)).toBe(false);
    expect(outsideSwitchShown(s, login({ linked: true }), false)).toBe(false);
    expect(outsideSwitchShown(summary({ outsideAllowed: false }), login(), false)).toBe(false);
    // A mark that is set may always be cleared.
    expect(
      outsideSwitchShown(summary({ outsideAllowed: false }), login({ outside: true }), true),
    ).toBe(true);
  });

  it('says what Remove link does, and what required mode adds', () => {
    const optional = removeLinkText(summary(), 'pat@example.com');
    expect(optional).toContain('ends their sessions on every device');
    expect(optional).toContain('until they link again');
    const required = removeLinkText(summary({ mode: 'required' }), 'pat@example.com');
    expect(required).toContain('must sign in with their password and link again');
    expect(required).toContain('Contoso');
    const own = removeLinkText(summary({ mode: 'required' }), 'pat@example.com', true);
    expect(own).toContain('ends your sessions on every device, this one too');
    expect(own).toContain('you must sign in with your password');
  });

  it('says what an unlinked login does', () => {
    expect(notLinkedText(summary(), login({ owner: true }))).toContain('original account');
    expect(notLinkedText(summary(), login({ outside: true }))).toContain('outside person');
    expect(notLinkedText(summary({ mode: 'required' }), login())).toContain('must link');
    expect(notLinkedText(summary(), login())).toContain('Settings > Profile');
  });
});

describe('change email', () => {
  it('checks the new address as the brain stores it', () => {
    expect(emailProblem('', 'a@b.com')).toBe('Enter the new email.');
    expect(emailProblem('not an email', 'a@b.com')).toBe('Enter a valid email address.');
    expect(emailProblem(' A@B.com ', 'a@b.com')).toBe('That is already the email of this login.');
    expect(emailProblem(' New@B.com ', 'a@b.com')).toBeNull();
    // A legacy mixed-case row: the lower-case form is a change.
    expect(emailProblem('a@b.com', 'A@b.com')).toBeNull();
  });

  it('warns when the company directory manages the login', () => {
    const done = { ok: true as const, email: 'n@b.com', oldEmail: 'o@b.com', scim: false };
    expect(emailChangedText(done)).toBe('Email changed to n@b.com');
    expect(emailChangedText({ ...done, scim: true })).toContain('change it there too');
  });
});
