import { describe, expect, it } from 'vitest';
import { addDays } from './data.service';
import { buildDemoState } from './demo-data';

describe('buildDemoState', () => {
  it('generates 90 days of demo data anchored to the given today date', () => {
    const today = '2026-12-02';
    const start = addDays(today, -90);
    const s = buildDemoState(today, 'uk', 'dark');

    expect(s.onboarded).toBe(true);
    expect(s.theme).toBe('dark');
    expect(s.goal?.startDate).toBe(start);

    const logDates = Object.keys(s.logs ?? {}).sort();
    expect(logDates[0] >= start).toBe(true);
    expect(logDates[logDates.length - 1]).toBe(today);
    expect(logDates.length).toBeGreaterThan(75);
    expect(s.logs?.[today]?.entries.length).toBeGreaterThan(0);

    const notedDays = Object.values(s.logs ?? {}).filter((d) => d.note.trim().length > 0);
    expect(notedDays.length).toBeGreaterThanOrEqual(8);

    expect(s.weighIns?.[0].date).toBe(start);
    expect(s.weighIns?.at(-1)?.date).toBe(today);
    expect(s.weighIns!.length).toBeGreaterThan(60);

    expect(s.measurements!.length).toBeGreaterThanOrEqual(6);
    expect(s.checkIns!.length).toBeGreaterThanOrEqual(12);
    expect(s.userFoods?.length).toBe(1);
    expect(s.favorites?.length).toBe(3);
  });
});
