import { describe, expect, it } from 'vitest';
import {
  alertFix,
  alertHeadline,
  alertHref,
  alertImpact,
  alertProbes,
  alertTitle,
  alertsTitle,
  nextTryText,
  providerAlertsOf,
  queuePauseOf,
  stillFailingText,
  type ProviderAlert,
} from './provider-alerts';

const NOW = new Date('2026-10-04T10:00:00');

const outage = (over: Partial<ProviderAlert> = {}): ProviderAlert => ({
  subject: 'embedding',
  code: 'quota',
  permanent: true,
  reason: 'The provider account has no credits or quota left.',
  provider: 'openai',
  model: 'text-embedding-3-large',
  since: new Date('2026-10-04T08:14:00').toISOString(),
  paused: true,
  nextProbeAt: new Date('2026-10-04T10:20:00').toISOString(),
  waiting: 30,
  ...over,
});

describe('provider alert words (the 2026-10-04 no-credits case)', () => {
  it('says what fails, since when, why, what it does, and how many wait', () => {
    const a = outage();
    // The time is 24 hour on every locale (formatClock).
    expect(alertHeadline(a, NOW)).toBe(
      'Embeddings are failing since 08:14: The provider account has no credits or quota left.',
    );
    // Not today: the day comes first.
    expect(alertHeadline(a, new Date('2026-10-05T10:00:00'))).toMatch(
      /^Embeddings are failing since 4 Oct, 08:14: /,
    );
    expect(alertImpact(a)).toBe(
      'New files are not indexed and search has less context. 30 items wait.',
    );
    expect(alertImpact(outage({ waiting: 1 }))).toMatch(/1 item waits\.$/);
    expect(alertImpact(outage({ waiting: null }))).not.toMatch(/wait/);
  });

  it('gives the fix by error code, and where', () => {
    expect(alertFix(outage())).toMatch(/Add credits to the OpenAI account/);
    expect(alertFix(outage({ code: 'auth' }))).toMatch(
      /Check the provider key in Settings, Provider keys/,
    );
    expect(alertFix(outage({ code: 'model' }))).toMatch(/Pick a model/);
    expect(alertFix(outage({ code: 'workspace', provider: 'anthropic' }))).toBe(
      'Add or check the Anthropic workspace id on the key in Settings, Provider keys.',
    );
    expect(alertFix(outage({ code: 'server', permanent: false }))).toMatch(/retries by itself/);
    expect(alertHref(outage())).toBe('/settings/embedding');
    expect(alertHref(outage({ subject: 'extraction' }))).toBe('/settings/ai-workers');
  });

  it('names the decider and the box policy, with their own fix and no "Try again"', () => {
    const d = outage({
      subject: 'decision',
      code: 'privacy_route',
      waiting: null,
      paused: false,
      nextProbeAt: null,
    });
    expect(alertHeadline(d, NOW)).toMatch(/^The decider is failing since /);
    expect(alertImpact(d)).toMatch(/run without the decider/);
    expect(alertFix(d)).toMatch(/lower its privacy level.*never lowers it by itself.*press Test/);
    expect(alertFix({ ...d, code: 'timeout' })).toMatch(/Raise the decider's timeout/);
    expect(alertHref(d)).toBe('/settings/ai-workers');
    expect(alertProbes(d)).toBe(false);
    const p = outage({ subject: 'model_policy', code: 'policy', waiting: null });
    expect(alertTitle(p)).toBe('The box policy blocked a model');
    expect(alertProbes(p)).toBe(false);
    expect(alertProbes(outage())).toBe(true);
  });

  it('a subject this client does not know does not break the words', () => {
    const u = outage({ subject: 'speech' as never, waiting: null });
    expect(alertTitle(u)).toBe('A model provider is failing');
    expect(alertImpact(u)).toBe('');
  });

  it('says when the brain tries again', () => {
    expect(nextTryText(outage(), NOW)).toBe('The memory core tries again in 20 min.');
    expect(nextTryText(outage({ nextProbeAt: null }), NOW)).toBeNull();
  });
});

describe('provider alerts on GET /api/embedding/recover', () => {
  it('reads the alerts the brain sends', () => {
    const a = outage();
    expect(providerAlertsOf({ alerts: [a] })).toEqual([a]);
  });

  it('adds otherAlerts, the subjects an older client does not know', () => {
    const a = outage();
    const d = outage({ subject: 'decision', code: 'auth' });
    expect(providerAlertsOf({ alerts: [a], otherAlerts: [d] })).toEqual([a, d]);
    expect(providerAlertsOf({ alerts: [], otherAlerts: [d] })).toEqual([d]);
    // A list that is not an array reads as none.
    expect(providerAlertsOf({ alerts: [a], otherAlerts: 'x' })).toEqual([a]);
  });

  it('no answer, or one with no list, reads as none', () => {
    expect(providerAlertsOf({})).toEqual([]);
    expect(providerAlertsOf({ alerts: 'x' })).toEqual([]);
    expect(providerAlertsOf(null)).toEqual([]);
    expect(providerAlertsOf(undefined)).toEqual([]);
  });
});

describe('the rail label for several outages', () => {
  it('names one subject, the embedding pair, or says something generic', () => {
    const e = outage({ subject: 'embedding' });
    const x = outage({ subject: 'extraction' });
    const d = outage({ subject: 'decision' });
    expect(alertsTitle([])).toBe('');
    expect(alertsTitle([d])).toBe('The decider is failing');
    expect(alertsTitle([e, x])).toBe('Embeddings and extraction are failing');
    expect(alertsTitle([d, e])).toBe('Several model calls are failing');
    expect(alertsTitle([d, e, x])).toBe('Several model calls are failing');
  });
});

describe("the paused extract queue (the Activity column's Resume)", () => {
  it('is the outage that holds the queue paused, of a subject the brain probes', () => {
    const paused = outage({ subject: 'extraction', code: 'auth' });
    expect(queuePauseOf([outage({ subject: 'decision' }), paused])).toBe(paused);
    expect(queuePauseOf([outage({ subject: 'embedding' })])?.subject).toBe('embedding');
  });

  it('is null with no outage, one that does not pause, or one "Resume" cannot help', () => {
    expect(queuePauseOf([])).toBeNull();
    expect(queuePauseOf([outage({ paused: false })])).toBeNull();
    expect(queuePauseOf([outage({ subject: 'model_policy' })])).toBeNull();
    expect(queuePauseOf([outage({ subject: 'decision' })])).toBeNull();
  });

  it('says what still fails after a try, with the fix', () => {
    const a = outage({
      subject: 'extraction',
      code: 'auth',
      provider: 'openrouter',
      reason: 'The provider refused the API key.',
    });
    expect(stillFailingText([a])).toBe(
      'It still fails: The provider refused the API key. Check the provider key in Settings, Provider keys, or switch provider in Settings, AI workers.',
    );
    // A reason with no full stop reads the same.
    expect(stillFailingText([{ ...a, reason: 'The provider refused the API key' }])).toBe(
      stillFailingText([a]),
    );
  });

  it('says nothing when all works, or when only an outage it does not probe is left', () => {
    expect(stillFailingText([])).toBeNull();
    expect(stillFailingText([outage({ subject: 'decision' })])).toBeNull();
  });
});
