import { signal } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { defaultBfMethod, manualSeries, migrateBfMethod, navyBodyFat, navySeries, visualSeries } from './body-fat';
import type { DataService } from './data.service';
import type { MeasureEntry, WeighIn } from './models';
import { applySaved } from './persistence';

const male = { sex: 'male' as const, heightCm: 180 };
const female = { sex: 'female' as const, heightCm: 165 };

const ms: MeasureEntry[] = [
  { date: '2026-11-01', values: { neck: 38, waist: 90, hips: 100 } },
  { date: '2026-11-08', values: { waist: 88, bf: 20 } },
  { date: '2026-11-15', values: { neck: 38, waist: 86, bf: 18 } },
];
const wis: WeighIn[] = [
  { date: '2026-11-01', kg: 80, bf: 21 },
  { date: '2026-11-02', kg: 79.8 },
  { date: '2026-11-09', kg: 79.2, bf: 19.5 },
];

describe('US Navy body fat', () => {
  it('matches the formula by hand', () => {
    const v = navyBodyFat('male', 180, 38, 90)!;
    expect(v).toBeCloseTo(495 / (1.0324 - 0.19077 * Math.log10(52) + 0.15456 * Math.log10(180)) - 450, 10);
    expect(v).toBeGreaterThan(15);
    expect(v).toBeLessThan(25);
    const f = navyBodyFat('female', 165, 33, 80, 100)!;
    expect(f).toBeCloseTo(495 / (1.29579 - 0.35004 * Math.log10(80 + 100 - 33) + 0.221 * Math.log10(165)) - 450, 10);
  });

  it('needs neck and waist (and hips for women) and a waist larger than the neck', () => {
    expect(navyBodyFat('male', 180, undefined, 90)).toBeUndefined();
    expect(navyBodyFat('male', 180, 38, undefined)).toBeUndefined();
    expect(navyBodyFat('male', 180, 40, 40)).toBeUndefined();
    expect(navyBodyFat('female', 165, 33, 80)).toBeUndefined();
  });

  it('gives one value per measurement day that has the needed values on that day', () => {
    const s = navySeries(male, ms);
    expect(s.map((p) => p.date)).toEqual(['2026-11-01', '2026-11-15']);
    expect(s[0].v).toBeCloseTo(navyBodyFat('male', 180, 38, 90)!, 10);
    expect(s[1].v).toBeCloseTo(navyBodyFat('male', 180, 38, 86)!, 10);
    expect(s[1].v).toBeLessThan(s[0].v);
  });

  it('needs the hips of the same day for women', () => {
    const s = navySeries(female, ms);
    expect(s.map((p) => p.date)).toEqual(['2026-11-01']);
  });
});

describe('body fat series', () => {
  it('manual = weigh-in values, visual = measurement "by picture" values, kept apart', () => {
    expect(manualSeries(wis)).toEqual([
      { date: '2026-11-01', v: 21 },
      { date: '2026-11-09', v: 19.5 },
    ]);
    expect(visualSeries(ms)).toEqual([
      { date: '2026-11-08', v: 20 },
      { date: '2026-11-15', v: 18 },
    ]);
  });
});

describe('body fat method migration', () => {
  it('default: formula if any day gives a value, else manual if any weigh-in has body fat, else formula', () => {
    expect(defaultBfMethod(male, ms, wis)).toBe('navy');
    expect(defaultBfMethod(male, [], wis)).toBe('manual');
    expect(defaultBfMethod(male, [ms[1]], [])).toBe('navy');
    expect(defaultBfMethod(male, [], [])).toBe('navy');
  });

  it('old saves (and the removed "visual" method) get the default', () => {
    expect(migrateBfMethod('visual', undefined, male, ms, wis)).toBe('navy');
    expect(migrateBfMethod('visual', undefined, male, [ms[1]], wis)).toBe('manual');
    expect(migrateBfMethod(undefined, undefined, male, [], wis)).toBe('manual');
    expect(migrateBfMethod('navy', undefined, male, [], wis)).toBe('manual');
    expect(migrateBfMethod('visual', 1, male, [], [])).toBe('navy');
  });

  it('a choice made after the change stays, even without data', () => {
    expect(migrateBfMethod('manual', 2, male, ms, [])).toBe('manual');
    expect(migrateBfMethod('navy', 2, male, [], wis)).toBe('navy');
    expect(migrateBfMethod('visual', 2, male, [], wis)).toBe('manual');
  });

  function fake() {
    return {
      onboarded: signal(false),
      profile: signal({ ...male, age: 30, activity: 'light', exercise: 0 }),
      weighIns: signal<WeighIn[]>([]),
      measurements: signal<MeasureEntry[]>([]),
      bfMethod: signal<string>('navy'),
      dashSections: signal<{ id: string; visible: boolean }[]>([]),
    } as unknown as DataService;
  }

  it('applySaved: an old save with method "visual" and extra fields loads and picks the default (formula, a day has Navy values)', () => {
    const d = fake();
    applySaved(d, { v: 1, bfMethod: 'visual', bfVisual: 17, bfManual: 22, profile: d.profile(), measurements: ms, weighIns: wis } as never);
    expect(d.bfMethod()).toBe('navy');
    expect(d.measurements()).toEqual(ms);
  });

  it('applySaved: a save without any measurement day with Navy values but with weigh-in body fat becomes manual', () => {
    const d = fake();
    applySaved(d, { v: 1, bfMethod: 'visual', bfVisual: 17, profile: d.profile(), measurements: [], weighIns: wis } as never);
    expect(d.bfMethod()).toBe('manual');
  });

  it('applySaved: the saved choice (bfV 2) is kept', () => {
    const d = fake();
    applySaved(d, { v: 1, bfMethod: 'manual', bfV: 2, profile: d.profile(), measurements: ms, weighIns: [] } as never);
    expect(d.bfMethod()).toBe('manual');
  });
});
