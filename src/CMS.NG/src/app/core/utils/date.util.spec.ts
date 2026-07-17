import { addDays, addYears, mondayOf, parseIso, toIso } from './date.util';

describe('date.util', () => {
  describe('toIso', () => {
    it('serializes a local Date to yyyy-MM-dd', () => {
      expect(toIso(new Date(2026, 6, 14))).toBe('2026-07-14');
    });

    it('zero-pads single-digit months and days', () => {
      expect(toIso(new Date(2026, 0, 5))).toBe('2026-01-05');
    });

    /**
     * The bug this whole module exists to prevent. At UTC+8, local midnight on 2026-07-14 is
     * 2026-07-13T16:00Z — so toISOString().split('T')[0] would report the PREVIOUS day. Local
     * components must be used. (In a UTC test runner the naive version happens to agree, so this
     * asserts the property directly rather than trusting the runner's timezone.)
     */
    it('does not shift the day backwards for a date near local midnight', () => {
      const midnight = new Date(2026, 6, 14, 0, 0, 0);

      expect(toIso(midnight)).toBe('2026-07-14');
      expect(toIso(midnight)).toBe(
        `${midnight.getFullYear()}-${`${midnight.getMonth() + 1}`.padStart(2, '0')}-${`${midnight.getDate()}`.padStart(2, '0')}`,
      );
    });

    it('returns null for null / undefined', () => {
      expect(toIso(null)).toBeNull();
      expect(toIso(undefined)).toBeNull();
    });
  });

  describe('parseIso', () => {
    it('parses yyyy-MM-dd to a Date at local midnight', () => {
      const parsed = parseIso('2026-07-14')!;

      expect(parsed.getFullYear()).toBe(2026);
      expect(parsed.getMonth()).toBe(6); // zero-based
      expect(parsed.getDate()).toBe(14);
      expect(parsed.getHours()).toBe(0);
    });

    it('tolerates a full ISO datetime by taking the date part', () => {
      expect(parseIso('2026-07-14T00:00:00')!.getDate()).toBe(14);
    });

    it('round-trips with toIso', () => {
      expect(toIso(parseIso('2026-07-14'))).toBe('2026-07-14');
    });

    it('returns null for null / empty', () => {
      expect(parseIso(null)).toBeNull();
      expect(parseIso('')).toBeNull();
    });
  });

  describe('addYears', () => {
    it('adds whole years, preserving month and day', () => {
      expect(toIso(addYears(new Date(2026, 6, 14), 10))).toBe('2036-07-14');
    });

    it('does not mutate the input', () => {
      const original = new Date(2026, 6, 14);
      addYears(original, 10);

      expect(original.getFullYear()).toBe(2026);
    });
  });

  describe('addDays', () => {
    it('adds whole days, crossing a month boundary', () => {
      expect(toIso(addDays(new Date(2026, 2, 30), 3))).toBe('2026-04-02');
    });

    it('subtracts with a negative count', () => {
      expect(toIso(addDays(new Date(2026, 2, 16), -7))).toBe('2026-03-09');
    });

    it('does not mutate the input', () => {
      const original = new Date(2026, 2, 16);
      addDays(original, 7);

      expect(toIso(original)).toBe('2026-03-16');
    });
  });

  describe('mondayOf', () => {
    it('returns the same day when it is already a Monday', () => {
      // 2026-03-16 is a Monday.
      expect(toIso(mondayOf(new Date(2026, 2, 16)))).toBe('2026-03-16');
    });

    it('snaps a mid-week day back to its Monday', () => {
      // 2026-03-19 (Thursday) → 2026-03-16.
      expect(toIso(mondayOf(new Date(2026, 2, 19)))).toBe('2026-03-16');
    });

    it('snaps Sunday back six days, not forward one', () => {
      // 2026-03-22 (Sunday) belongs to the Mon 3/16 week.
      expect(toIso(mondayOf(new Date(2026, 2, 22)))).toBe('2026-03-16');
    });
  });
});
