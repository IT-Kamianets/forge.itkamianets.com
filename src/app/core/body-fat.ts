import type { BfMethod, MeasureEntry, Profile, WeighIn } from './models';

/** Key of the visual ("by picture") body fat % kept next to the cm values of a measurement day. */
export const VISUAL_BF_KEY = 'bf';

export interface BfPoint {
  date: string;
  v: number;
}

/**
 * US Navy body fat % from neck, waist (and hips for women) in cm and the height. `undefined` when a needed
 * value is missing or the numbers do not make sense (waist not larger than neck).
 */
export function navyBodyFat(sex: Profile['sex'], heightCm: number, neck?: number, waist?: number, hips?: number): number | undefined {
  if (!neck || !waist || waist <= neck) return undefined;
  if (sex === 'male') {
    return 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(heightCm)) - 450;
  }
  if (!hips) return undefined;
  return 495 / (1.29579 - 0.35004 * Math.log10(waist + hips - neck) + 0.221 * Math.log10(heightCm)) - 450;
}

/** One Navy value per measurement day that has the needed circumferences on that same day, oldest first. */
export function navySeries(profile: Pick<Profile, 'sex' | 'heightCm'>, measurements: readonly MeasureEntry[]): BfPoint[] {
  const out: BfPoint[] = [];
  for (const m of measurements) {
    const v = navyBodyFat(profile.sex, profile.heightCm, m.values['neck'], m.values['waist'], m.values['hips']);
    if (v !== undefined && isFinite(v)) out.push({ date: m.date, v });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Body fat typed at weigh-ins, oldest first. */
export function manualSeries(weighIns: readonly WeighIn[]): BfPoint[] {
  return weighIns
    .filter((w) => w.bf !== undefined)
    .map((w) => ({ date: w.date, v: w.bf! }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** The "by picture" values of the measurement days, oldest first. */
export function visualSeries(measurements: readonly MeasureEntry[]): BfPoint[] {
  return measurements
    .filter((m) => m.values[VISUAL_BF_KEY] !== undefined)
    .map((m) => ({ date: m.date, v: m.values[VISUAL_BF_KEY] }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * The body fat method to start with: the formula if any measurement day gives a value, else manual if any
 * weigh-in has body fat, else the formula.
 */
export function defaultBfMethod(profile: Pick<Profile, 'sex' | 'heightCm'>, measurements: readonly MeasureEntry[], weighIns: readonly WeighIn[]): BfMethod {
  if (navySeries(profile, measurements).length) return 'navy';
  if (manualSeries(weighIns).length) return 'manual';
  return 'navy';
}

/**
 * Method of an older save. Saves from before the two metrics were separated (`bfV` < 2: the method then could not be
 * chosen, and `visual` no longer exists) get the default; a choice made since then stays.
 */
export function migrateBfMethod(
  saved: string | undefined,
  bfV: number | undefined,
  profile: Pick<Profile, 'sex' | 'heightCm'>,
  measurements: readonly MeasureEntry[],
  weighIns: readonly WeighIn[],
): BfMethod {
  if ((bfV ?? 1) >= 2 && (saved === 'navy' || saved === 'manual')) return saved;
  return defaultBfMethod(profile, measurements, weighIns);
}
