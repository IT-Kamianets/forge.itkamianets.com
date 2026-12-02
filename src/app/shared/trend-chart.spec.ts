import { describe, expect, it } from 'vitest';
import { niceAxis } from './trend-chart';

describe('trend chart axis', () => {
  const top = (lo: number, hi: number) => {
    const { min, step } = niceAxis(lo, hi);
    return min + 2 * step;
  };

  it('ends at the next nice step above the data, not at a doubled one', () => {
    expect(top(1300, 5571)).toBe(6000);
    expect(top(1800, 7200)).toBe(8000);
    expect(top(1700, 3300)).toBeLessThanOrEqual(4500);
  });

  it('always covers the data', () => {
    for (const [lo, hi] of [[78.1, 81.7], [1500, 2600], [0, 5571], [12.3, 12.3], [19.7, 30]]) expect(top(lo, hi)).toBeGreaterThanOrEqual(hi);
  });
});
