import { Router } from '@angular/router';
import { DataService } from '../../core/data.service';
import { Text } from '../../core/models';

/** Accepts both "1,5" and "1.5"; null when empty or not a non-negative number. */
export function parseNum(text: string | number | null | undefined): number | null {
  if (text === null || text === undefined || String(text).trim() === '') return null;
  const v = parseFloat(String(text).replace(',', '.'));
  return isFinite(v) && v >= 0 ? v : null;
}

/** A number as input text (decimal comma in Ukrainian), up to 3 decimals, no trailing zeros. */
export function numText(v: number | null | undefined, uk: boolean): string {
  if (v === null || v === undefined || !isFinite(v)) return '';
  const s = String(+v.toFixed(3));
  return uk ? s.replace('.', ',') : s;
}

export const round1 = (v: number) => Math.round(v * 10) / 10;
export const round3 = (v: number) => Math.round(v * 1000) / 1000;

export const SERVING: Text = { en: 'serving', uk: 'порція' };

/** Go back where the user came from (or to the diary on a cold start). */
export function goBack(router: Router, fallback = '/food') {
  if (history.length > 1) history.back();
  else router.navigateByUrl(fallback);
}

/** Only http(s) links are shown as links. */
export function safeLink(url: string | undefined): string | null {
  const u = (url ?? '').trim();
  if (!u) return null;
  const full = /^[a-z][a-z0-9+.-]*:/i.test(u) ? u : 'https://' + u;
  try {
    const p = new URL(full);
    return p.protocol === 'http:' || p.protocol === 'https:' ? p.href : null;
  } catch {
    return null;
  }
}

/** How many logged entries use a food. */
export function usedCount(data: DataService, foodId: string): number {
  let n = 0;
  for (const day of Object.values(data.logs())) for (const e of day.entries) if (e.foodId === foodId) n++;
  return n;
}

/**
 * Turn every logged entry of a food into a quick-add entry with the same name and macros,
 * so the diary keeps its numbers when the food is deleted.
 */
export function detachFromLog(data: DataService, foodId: string, lang: 'en' | 'uk') {
  for (const [date, day] of Object.entries(data.logs())) {
    for (const e of day.entries) {
      if (e.foodId !== foodId) continue;
      const m = data.entryMacros(e);
      data.updateEntry(date, e.id, {
        foodId: undefined,
        unit: undefined,
        quick: { name: data.entryName(e, lang), kcal: round1(m.kcal), protein: round1(m.protein), carbs: round1(m.carbs), fat: round1(m.fat) },
      });
    }
  }
}

/** Display number for a nutrient amount: fewer decimals for bigger values. */
export function nutDigits(v: number): number {
  return v >= 100 ? 0 : v >= 10 ? 1 : 2;
}

/** Food emojis for the picker. */
export const FOOD_EMOJIS =
  '🍳 🥞 🧇 🥓 🥩 🍗 🍖 🌭 🍔 🍟 🍕 🥪 🥙 🧆 🌮 🌯 🫔 🥗 🥘 🫕 🍝 🍜 🍲 🍛 🍣 🍱 🥟 🍤 🍙 🍚 🍘 🥡 🍢 🍡 🥧 🍰 🎂 🧁 🍮 🍩 🍪 🍫 🍬 🍭 🍯 🍦 🍨 🍧 🥣 🍞 🥐 🥖 🥨 🥯 🧀 🥚 🧈 🥛 ☕ 🍵 🧃 🥤 🧋 🍺 🍷 🥂 🍎 🍏 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍈 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🍆 🥑 🥦 🥬 🥒 🌶️ 🫑 🌽 🥕 🫒 🧄 🧅 🥔 🍠 🫘 🥜 🌰 🍄 🐟 🦐 🦑 🦀 🧂 💪 🍽️'.split(
    ' ',
  );

/** First emoji / symbol of whatever the user typed. */
export function firstGrapheme(s: string): string {
  const t = s.trim();
  if (!t) return '';
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: object) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
  if (Seg) for (const x of new Seg(undefined, { granularity: 'grapheme' }).segment(t)) return x.segment;
  return Array.from(t)[0] ?? '';
}
