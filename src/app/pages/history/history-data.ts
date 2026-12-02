import { DataService } from '../../core/data.service';
import { I18n } from '../../core/i18n.service';
import { Macros } from '../../core/models';
import { Bucket, Grain, labelIndices, mean } from '../../shared/period';

/** Numbers behind the history charts. Today is unfinished: it can be drawn as its own bar but never enters an average. */

export const MACROS = ['protein', 'fat', 'carbs'] as const;
export const KCAL_PER_G = { protein: 4, fat: 9, carbs: 4 } as const;

export interface IntakeRow {
  bucket: Bucket;
  /** Finished days with food logged inside the bucket. */
  days: string[];
  /** Mean per logged day (null: no logged day). */
  avg: Macros | null;
  /** Mean calorie target over every day of the bucket (so the line has no holes). */
  target: number | null;
  /** Daily bars only: today's running total, drawn lighter. */
  partial: Macros | null;
}

/** Mean of macros over the given days. */
export function meanMacros(data: DataService, days: string[]): Macros | null {
  if (!days.length) return null;
  const sum = { kcal: 0, protein: 0, fat: 0, carbs: 0 };
  for (const d of days) {
    const t = data.dayTotals(d);
    sum.kcal += t.kcal;
    sum.protein += t.protein;
    sum.fat += t.fat;
    sum.carbs += t.carbs;
  }
  const n = days.length;
  return { kcal: sum.kcal / n, protein: sum.protein / n, fat: sum.fat / n, carbs: sum.carbs / n };
}

export function finishedLogged(data: DataService, dates: string[]): string[] {
  return dates.filter((d) => data.isFinished(d) && data.isLogged(d));
}

export function intakeRows(data: DataService, buckets: Bucket[], grain: Grain): IntakeRow[] {
  return buckets.map((bucket) => {
    const days = finishedLogged(data, bucket.dates);
    const todayIn = grain === 'day' && bucket.dates[0] === data.today && data.isLogged(data.today);
    return {
      bucket,
      days,
      avg: meanMacros(data, days),
      target: mean(bucket.dates.map((d) => data.targets(d).kcal)),
      partial: todayIn ? data.dayTotals(data.today) : null,
    };
  });
}

export interface BalanceRow {
  bucket: Bucket;
  days: string[];
  intake: number | null;
  ref: number | null;
  /** Mean of (eaten − reference) over the days that have both. */
  bal: number | null;
}

export function balanceRows(data: DataService, buckets: Bucket[], mode: 'exp' | 'target'): BalanceRow[] {
  const exp = new Map(data.expenditure().map((e) => [e.date, e.kcal]));
  return buckets.map((bucket) => {
    const days = finishedLogged(data, bucket.dates);
    const refOf = (d: string) => (mode === 'exp' ? (exp.get(d) ?? null) : data.targets(d).kcal);
    const both = days.filter((d) => refOf(d) !== null);
    return {
      bucket,
      days,
      intake: mean(days.map((d) => data.dayTotals(d).kcal)),
      ref: mean(both.map((d) => refOf(d)!)),
      bal: mean(both.map((d) => data.dayTotals(d).kcal - refOf(d)!)),
    };
  });
}

/** "Mon 3 Dec", "23 Nov – 29 Nov", "November 2026": what one bar covers. */
export function bucketTitle(i18n: I18n, b: Bucket, grain: Grain): string {
  if (grain === 'day') return i18n.date(b.start, { weekday: 'short', day: 'numeric', month: 'short', year: yearOpt(b.start) });
  if (grain === 'month') return i18n.date(b.start, { month: 'long', year: 'numeric' }).replace(/ р\./g, '');
  const y = b.start.slice(0, 4) === b.end.slice(0, 4);
  const left = i18n.date(b.start, y ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: '2-digit' });
  return `${left} – ${i18n.date(b.end, { day: 'numeric', month: 'short', year: '2-digit' })}`.replace(/ р\./g, '');
}

const yearOpt = (iso: string): 'numeric' | undefined => (iso.slice(0, 4) === new Date().getFullYear().toString() ? undefined : 'numeric');

/** The few axis labels of a chart. */
export function axisLabels(i18n: I18n, buckets: Bucket[], grain: Grain): { i: number; text: string }[] {
  const idx = labelIndices(buckets.length, buckets.length <= 7 ? 7 : 4);
  return idx.map((i) => {
    const d = buckets[i].start;
    const text =
      grain === 'month'
        ? i18n.date(d, { month: 'short', year: '2-digit' }).replace(/ р\./g, '')
        : buckets.length <= 7 && grain === 'day'
          ? i18n.date(d, { weekday: 'short' })
          : i18n.date(d, { day: 'numeric', month: 'short' });
    return { i, text };
  });
}
