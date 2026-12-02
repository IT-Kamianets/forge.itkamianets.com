import { describe, expect, it } from 'vitest';
import { bucketsOf, grainFor, labelIndices, periodRange } from './period';

describe('period', () => {
  it('turns a timeframe into a range ending today', () => {
    expect(periodRange(7, '2026-12-02', '2026-10-01')).toEqual({ from: '2026-11-26', to: '2026-12-02', n: 7 });
    expect(periodRange('all', '2026-12-02', '2026-10-01')).toMatchObject({ from: '2026-10-01', n: 63 });
  });

  it('shows at least a week for "all" when the history is short', () => {
    expect(periodRange('all', '2026-12-02', '2026-12-01')).toEqual({ from: '2026-11-26', to: '2026-12-02', n: 7 });
    expect(periodRange('all', '2026-12-02', '2027-01-01').n).toBe(7);
  });

  it('picks day, week and month bars', () => {
    expect(grainFor(30)).toBe('day');
    expect(grainFor(92)).toBe('day');
    expect(grainFor(180)).toBe('week');
    expect(grainFor(365)).toBe('week');
    expect(grainFor(500)).toBe('month');
  });

  it('cuts Monday-based weeks and clips the ends', () => {
    // 2026-12-02 is a Wednesday
    const b = bucketsOf('2026-11-18', '2026-12-02', 'week');
    expect(b.map((x) => [x.start, x.end])).toEqual([
      ['2026-11-18', '2026-11-22'],
      ['2026-11-23', '2026-11-29'],
      ['2026-11-30', '2026-12-02'],
    ]);
    expect(b.flatMap((x) => x.dates)).toHaveLength(15);
  });

  it('cuts calendar months', () => {
    const b = bucketsOf('2026-01-15', '2026-03-10', 'month');
    expect(b.map((x) => [x.start, x.end])).toEqual([
      ['2026-01-15', '2026-01-31'],
      ['2026-02-01', '2026-02-28'],
      ['2026-03-01', '2026-03-10'],
    ]);
  });

  it('keeps every day exactly once', () => {
    for (const g of ['day', 'week', 'month'] as const) {
      const dates = bucketsOf('2025-12-31', '2027-01-02', g).flatMap((x) => x.dates);
      expect(new Set(dates).size).toBe(dates.length);
      expect(dates).toHaveLength(368);
    }
  });

  it('labels a few evenly spaced bars including the last', () => {
    expect(labelIndices(5)).toEqual([0, 1, 2, 3, 4]);
    const l = labelIndices(52);
    expect(l.at(-1)).toBe(51);
    expect(l.length).toBeLessThanOrEqual(7);
    expect(labelIndices(30)).toContain(29);
  });
});
