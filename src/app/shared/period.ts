import { Timeframe } from './timeframe';

/**
 * Periods of the history charts: a timeframe → a date range, and a range → bars.
 * Short ranges are daily bars, up to a year weekly averages, longer ranges monthly averages,
 * so a chart stays readable on a phone however long the history is.
 */
export type Grain = 'day' | 'week' | 'month';

export interface Bucket {
  /** First and last day of the bucket inside the period (a clipped week or month is shorter). */
  start: string;
  end: string;
  /** Every day of the bucket, oldest first. */
  dates: string[];
}

const DAY = 86400000;
const num = (iso: string) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY);
const iso = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
/** 0 = Monday … 6 = Sunday (day 0 of the epoch was a Thursday). */
const weekdayOf = (n: number) => (((n + 3) % 7) + 7) % 7;

export const DAILY_MAX = 92;
export const WEEKLY_MAX = 366;
const MIN_ALL_DAYS = 7;

/** Date range of a timeframe ending on `today`; 'all' starts on `first` (at least a week back). */
export function periodRange(tf: Timeframe, today: string, first: string): { from: string; to: string; n: number } {
  const t = num(today);
  const f = tf === 'all' ? Math.min(Math.min(num(first), t), t - (MIN_ALL_DAYS - 1)) : t - (tf - 1);
  return { from: iso(f), to: today, n: t - f + 1 };
}

/** Bar size for a period of `n` days. */
export function grainFor(n: number): Grain {
  return n <= DAILY_MAX ? 'day' : n <= WEEKLY_MAX ? 'week' : 'month';
}

/** Splits [from, to] into days, Monday-based weeks or calendar months (the first and last may be partial). */
export function bucketsOf(from: string, to: string, grain: Grain): Bucket[] {
  const a = num(from);
  const b = num(to);
  const out: Bucket[] = [];
  let s = a;
  while (s <= b) {
    let e: number;
    if (grain === 'day') e = s;
    else if (grain === 'week') e = s + (6 - weekdayOf(s));
    else {
      const d = new Date(s * DAY);
      e = Math.round(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / DAY) - 1;
    }
    e = Math.min(e, b);
    const dates: string[] = [];
    for (let k = s; k <= e; k++) dates.push(iso(k));
    out.push({ start: iso(s), end: iso(e), dates });
    s = e + 1;
  }
  return out;
}

/** Indices that get an axis label: about `max`, always the last bar, evenly spaced, none crowding the first. */
export function labelIndices(count: number, max = 6): number[] {
  if (count <= max) return Array.from({ length: count }, (_, i) => i);
  const step = Math.ceil(count / max);
  const out: number[] = [];
  for (let i = count - 1; i >= 0; i -= step) if (i >= step / 2 || i === count - 1) out.unshift(i);
  return out;
}

/** Mean of the numbers, null when there are none. */
export function mean(v: number[]): number | null {
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
}
