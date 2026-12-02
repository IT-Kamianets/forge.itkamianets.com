import { Injectable } from '@angular/core';
import { Food, Nutrients, Portion, Text } from './models';

/**
 * Open Food Facts (no API key). Text search goes through the search service,
 * barcodes through the product API. Values in OFF are per 100 g; most
 * micronutrients are given in grams and converted to the app's units here.
 */
const FIELDS = 'code,product_name,product_name_uk,product_name_en,brands,nutriments,serving_quantity,serving_size';

// app key -> [OFF nutriment, factor to the app's unit]
const NUTRIENTS: [string, string, number][] = [
  ['kcal', 'energy-kcal_100g', 1],
  ['protein', 'proteins_100g', 1],
  ['carbs', 'carbohydrates_100g', 1],
  ['fat', 'fat_100g', 1],
  ['fiber', 'fiber_100g', 1],
  ['sugar', 'sugars_100g', 1],
  ['addedSugar', 'added-sugars_100g', 1],
  ['starch', 'starch_100g', 1],
  ['satFat', 'saturated-fat_100g', 1],
  ['monoFat', 'monounsaturated-fat_100g', 1],
  ['polyFat', 'polyunsaturated-fat_100g', 1],
  ['transFat', 'trans-fat_100g', 1],
  ['omega3', 'omega-3-fat_100g', 1],
  ['omega6', 'omega-6-fat_100g', 1],
  ['cholesterol', 'cholesterol_100g', 1000],
  ['sodium', 'sodium_100g', 1000],
  ['potassium', 'potassium_100g', 1000],
  ['calcium', 'calcium_100g', 1000],
  ['iron', 'iron_100g', 1000],
  ['magnesium', 'magnesium_100g', 1000],
  ['phosphorus', 'phosphorus_100g', 1000],
  ['zinc', 'zinc_100g', 1000],
  ['copper', 'copper_100g', 1000],
  ['manganese', 'manganese_100g', 1000],
  ['selenium', 'selenium_100g', 1e6],
  ['iodine', 'iodine_100g', 1e6],
  ['vitA', 'vitamin-a_100g', 1e6],
  ['vitC', 'vitamin-c_100g', 1000],
  ['vitD', 'vitamin-d_100g', 1e6],
  ['vitE', 'vitamin-e_100g', 1000],
  ['vitK', 'vitamin-k_100g', 1e6],
  ['b1', 'vitamin-b1_100g', 1000],
  ['b2', 'vitamin-b2_100g', 1000],
  ['b3', 'vitamin-pp_100g', 1000],
  ['b5', 'pantothenic-acid_100g', 1000],
  ['b6', 'vitamin-b6_100g', 1000],
  ['b7', 'biotin_100g', 1e6],
  ['b9', 'vitamin-b9_100g', 1e6],
  ['b12', 'vitamin-b12_100g', 1e6],
  ['caffeine', 'caffeine_100g', 1000],
  ['alcohol', 'alcohol_100g', 0.789],
];

export interface OffProduct {
  code: string;
  product_name?: string;
  product_name_uk?: string;
  product_name_en?: string;
  brands?: string | string[];
  nutriments?: Record<string, number | string>;
  serving_quantity?: number | string;
  serving_size?: string;
}

/** "xx:ярмарка" / "en: Milk": a language tag OFF sometimes leaves in front of a name. */
const cleanName = (s: string | undefined): string => (s ?? '').replace(/^\s*[a-z]{2,3}:\s*/i, '').replace(/\s+/g, ' ').trim();

const UK_ONLY = /[іїєґІЇЄҐ]/;
const RU_ONLY = /[ыэъёЫЭЪЁ]/;
const CYRILLIC = /[\u0400-\u04ff]/;
const LATIN = /[A-Za-z]/;

/** Name quality, best first: 0 Ukrainian or English name, 1 other Latin or unmarked Cyrillic, 2 Russian or another script. */
export function nameTier(p: Pick<OffProduct, 'product_name' | 'product_name_uk' | 'product_name_en'>): 0 | 1 | 2 {
  const uk = cleanName(p.product_name_uk);
  const en = cleanName(p.product_name_en);
  if (uk || en) return 0;
  const name = cleanName(p.product_name);
  if (CYRILLIC.test(name)) return RU_ONLY.test(name) ? 2 : UK_ONLY.test(name) ? 0 : 1; // plain Cyrillic may be Russian
  return LATIN.test(name) ? 1 : 2;
}

/** "1 × 80.0g" → "80 г" (en "80 g"), "2 × 30g" → "2 × 30 г", "250.0 ml" → "250 мл". */
export function cleanServing(raw: string | undefined, grams: number): Text {
  const fmt = (n: number) => String(Math.round(n * 10) / 10).replace(/\.0$/, '');
  const unitOf = (u: string): [string, string] => {
    const x = u.toLowerCase();
    return x.startsWith('m') ? ['ml', 'мл'] : x.startsWith('o') ? ['oz', 'унц.'] : ['g', 'г'];
  };
  const text = (s: string | undefined): Text | null => {
    const m = (s ?? '').trim().match(/^(?:(\d+(?:[.,]\d+)?)\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*(g|gr|grams?|ml|oz|г|гр|мл)\.?$/i);
    if (!m) return null;
    const count = m[1] ? parseFloat(m[1].replace(',', '.')) : 1;
    const amount = fmt(parseFloat(m[2].replace(',', '.')));
    const u = /^(г|гр)$/i.test(m[3]) ? ['g', 'г'] : /^мл$/i.test(m[3]) ? ['ml', 'мл'] : unitOf(m[3]);
    const times = count === 1 ? '' : `${fmt(count)} × `;
    return { en: `${times}${amount} ${u[0]}`, uk: `${times}${amount} ${u[1]}` };
  };
  const clean = text(raw);
  if (clean) return clean;
  const label = (raw ?? '').trim();
  // a free text label ("1 cup (240.0 ml)"): only tidy the numbers
  if (label) {
    const tidy = label.replace(/(\d)\.0(?!\d)/g, '$1');
    return { en: tidy, uk: tidy.replace(/\bg\b/g, 'г').replace(/\bml\b/g, 'мл') };
  }
  const g = fmt(grams);
  return { en: `${g} g`, uk: `${g} г` };
}

function toFood(p: OffProduct): Food | null {
  const nut = p.nutriments ?? {};
  const n: Nutrients = {};
  for (const [key, field, k] of NUTRIENTS) {
    const v = nut[field];
    n[key] = v === undefined || v === '' ? null : +v * k;
  }
  const kj = nut['energy-kj_100g'] ?? nut['energy_100g'];
  if (n['kcal'] === null && kj !== undefined) n['kcal'] = +kj / 4.184;
  if (n['kcal'] === null) return null;
  const local = cleanName(p.product_name_uk) || cleanName(p.product_name) || cleanName(p.product_name_en);
  const en = cleanName(p.product_name_en) || cleanName(p.product_name) || local;
  if (!local && !en) return null;
  const portions: Portion[] = [];
  const sq = +(p.serving_quantity ?? 0);
  if (sq > 0) portions.push({ g: sq, amount: 1, label: cleanServing(p.serving_size, sq) });
  return {
    id: 'off-' + p.code,
    name: { en: en || local, uk: local || en },
    source: 'off',
    brand: cleanName(Array.isArray(p.brands) ? p.brands[0] : p.brands?.split(',')[0]) || undefined,
    barcode: p.code,
    n,
    portions,
  };
}

/** Products with a Ukrainian or English name first, Russian-only or unreadable names last (the search order is kept inside a tier). */
export function rankOff(hits: OffProduct[]): Food[] {
  return hits
    .map((p, i) => ({ food: toFood(p), tier: nameTier(p), i }))
    .filter((x): x is { food: Food; tier: 0 | 1 | 2; i: number } => x.food !== null)
    .sort((a, b) => a.tier - b.tier || a.i - b.i)
    .map((x) => x.food);
}

@Injectable({ providedIn: 'root' })
export class OffService {
  async search(query: string, lang: string, signal?: AbortSignal): Promise<Food[]> {
    const url =
      'https://search.openfoodfacts.org/search?' +
      new URLSearchParams({ q: query, page_size: '40', fields: FIELDS, langs: `${lang},en` }).toString();
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error('off ' + res.status);
    const body = (await res.json()) as { hits?: OffProduct[] };
    return rankOff(body.hits ?? []);
  }

  async byBarcode(code: string): Promise<Food | null> {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`);
    if (!res.ok) return null;
    const body = (await res.json()) as { status?: number; product?: OffProduct };
    return body.status === 1 && body.product ? toFood({ ...body.product, code }) : null;
  }
}
