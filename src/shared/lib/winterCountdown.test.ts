import { describe, expect, it } from 'vitest';
import { computeCountdown, getBirthdayCountdown, getNewYearCountdown } from './winterCountdown';

describe('winterCountdown', () => {
  it('computes days, hours, and minutes until target', () => {
    const now = new Date('2026-12-03T14:30:00');
    const target = new Date('2026-12-05T17:45:00');
    expect(computeCountdown(target, now)).toEqual({
      days: 2,
      hours: 3,
      minutes: 15,
      isToday: false,
    });
  });

  it('returns New Year countdown in December and holiday week in early January', () => {
    const dec = getNewYearCountdown(new Date('2026-12-31T22:00:00'));
    expect(dec.isHolidayWeek).toBe(false);
    expect(dec.year).toBe(2027);
    expect(dec.parts).toEqual({ days: 0, hours: 2, minutes: 0, isToday: false });

    const jan = getNewYearCountdown(new Date('2027-01-03T12:00:00'));
    expect(jan.isHolidayWeek).toBe(true);
    expect(jan.year).toBe(2027);
  });

  it('computes next birthday and wraps to next year after passing', () => {
    const before = getBirthdayCountdown({ month: 12, day: 20 }, new Date('2026-12-10T00:00:00'));
    expect(before).toEqual({ days: 10, hours: 0, minutes: 0, isToday: false });

    const today = getBirthdayCountdown({ month: 12, day: 20 }, new Date('2026-12-20T15:00:00'));
    expect(today.isToday).toBe(true);

    const after = getBirthdayCountdown({ month: 12, day: 20 }, new Date('2026-12-21T00:00:00'));
    expect(after.days).toBeGreaterThan(360);
    expect(after.isToday).toBe(false);
  });
});
