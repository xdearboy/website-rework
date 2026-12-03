import { describe, expect, it } from 'vitest';
import { isWinterSeason } from './winterTheme';

describe('winterTheme', () => {
  it('enables winter season automatically in December and January', () => {
    expect(isWinterSeason(new Date('2026-12-03T12:00:00Z'))).toBe(true);
    expect(isWinterSeason(new Date('2027-01-15T12:00:00Z'))).toBe(true);
    expect(isWinterSeason(new Date('2026-06-15T12:00:00Z'))).toBe(false);
    expect(isWinterSeason(new Date('2026-11-30T12:00:00Z'))).toBe(false);
  });
});
