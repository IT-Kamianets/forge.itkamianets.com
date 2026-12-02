/**
 * Pure helpers for month-grouped histories.
 * groupByMonth(rows, r => r.date, i18n)  →  [{ key: '2026-12', label: 'грудень 2026', items: [...] }, …]
 * monthLabel(i18n, '2026-12-01') → 'грудень 2026' (no trailing "р." that Intl adds in uk).
 */
export type LocaleLike = string | { locale(): string };

function loc(l: LocaleLike): string {
  return typeof l === 'string' ? l : l.locale();
}

/** "грудень 2026" / "December 2026" for an ISO date (any day of the month). */
export function monthLabel(locale: LocaleLike, iso: string): string {
  const parts = new Intl.DateTimeFormat(loc(locale), { month: 'long', year: 'numeric' }).formatToParts(
    new Date(iso.slice(0, 7) + '-15T12:00:00'),
  );
  const month = parts.find((p) => p.type === 'month')?.value ?? '';
  const year = parts.find((p) => p.type === 'year')?.value ?? '';
  return `${month} ${year}`.trim();
}

export interface MonthGroup<T> {
  /** yyyy-mm */
  key: string;
  label: string;
  items: T[];
}

/**
 * Groups items by calendar month of their ISO date. Groups are ordered newest first by default;
 * inside a group items are ordered the same way unless `itemsNewestFirst` says otherwise
 * (e.g. weight history: newest month first, days ascending inside).
 */
export function groupByMonth<T>(
  items: readonly T[],
  date: (t: T) => string,
  locale: LocaleLike,
  newestFirst = true,
  itemsNewestFirst = newestFirst,
): MonthGroup<T>[] {
  const sorted = [...items].sort((a, b) => {
    const x = date(a);
    const y = date(b);
    return itemsNewestFirst ? (x < y ? 1 : x > y ? -1 : 0) : x < y ? -1 : x > y ? 1 : 0;
  });
  const map = new Map<string, T[]>();
  for (const it of sorted) {
    const key = date(it).slice(0, 7);
    const list = map.get(key);
    if (list) list.push(it);
    else map.set(key, [it]);
  }
  return [...map.keys()]
    .sort((a, b) => (newestFirst ? (a < b ? 1 : -1) : a < b ? -1 : 1))
    .map((key) => ({ key, label: monthLabel(locale, key + '-01'), items: map.get(key)! }));
}
