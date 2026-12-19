import { describe, expect, it } from 'vitest';
import { timeZoneIds, timeZoneKeywords, timeZoneLabel, utcOffset } from './timezones';

const JAN = new Date('2026-01-15T12:00:00Z');

describe('timeZoneIds', () => {
  it("is the browser's list, sorted, UTC first and once", () => {
    const ids = timeZoneIds(() => ['Europe/London', 'UTC', 'Africa/Johannesburg', 'Europe/London']);
    expect(ids).toEqual(['UTC', 'Africa/Johannesburg', 'Europe/London']);
  });

  it('puts UTC on a list that leaves it out', () => {
    expect(timeZoneIds(() => ['Asia/Tokyo'])).toEqual(['UTC', 'Asia/Tokyo']);
  });

  it('falls back to a short list when the browser has none', () => {
    for (const supported of [
      undefined,
      () => [],
      () => {
        throw new Error('no');
      },
    ]) {
      const ids = timeZoneIds(supported as never);
      expect(ids[0]).toBe('UTC');
      expect(ids).toContain('Africa/Johannesburg');
    }
  });

  it('this runtime has a long list', () => {
    expect(timeZoneIds().length).toBeGreaterThan(300);
  });
});

describe('utcOffset', () => {
  it('names the offset at the given time', () => {
    expect(utcOffset('Africa/Johannesburg', JAN)).toBe('UTC+02:00');
    expect(utcOffset('America/New_York', JAN)).toBe('UTC-05:00');
    expect(utcOffset('UTC', JAN)).toBe('UTC');
  });

  it('gives nothing for an id it does not know', () => {
    expect(utcOffset('Not/A_Zone', JAN)).toBe('');
  });
});

describe('timeZoneLabel and timeZoneKeywords', () => {
  it('reads a zone as a person says it', () => {
    expect(timeZoneLabel('America/Argentina/Buenos_Aires')).toEqual({
      place: 'Argentina / Buenos Aires',
      region: 'America',
    });
    expect(timeZoneLabel('UTC')).toEqual({ place: 'UTC', region: '' });
  });

  it('lets a search find a zone by place, region or offset', () => {
    const k = timeZoneKeywords('Africa/Johannesburg', JAN);
    expect(k).toEqual(
      expect.arrayContaining([
        'Africa/Johannesburg',
        'Johannesburg',
        'Africa',
        'UTC+02:00',
        'UTC+2',
        '+2',
      ]),
    );
  });
});
