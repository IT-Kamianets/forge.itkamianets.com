import { BasicFood, basicByFoodId, matchBasicWords, normText } from './basic-foods';
import { Food, Portion, Text } from './models';

/**
 * Describe a meal in words ("2 eggs and toast", "200 г гречки, 2 скибки хліба") and get the foods with amounts.
 * Pure text parsing (no network, no AI). English and Ukrainian word lists are always both understood; the app
 * language only decides which list wins when a word exists in both.
 */

export interface ParsedItem {
  /**
   * Label of the group: the food in its base form with a capital ("Рис" for "150 г рису", "Яйце" for "2 яйця").
   * Words that are not in the basic-foods dictionary are shown as typed.
   */
  token: string;
  /** What to search for: the dictionary's base term when the food is known, else the typed words (stop words and plural endings removed). */
  name: string;
  /** The words as typed (amount and unit removed, stop words and plural endings off), also when the food is a dictionary one: own foods are matched against them. */
  typed?: string;
  /** Key of the basic-foods entry the words were recognised as (the search ranks its USDA ids first). */
  basic?: string;
  /** The food came after "with / з" ("кава з молоком" → the milk): a small default amount is assumed. */
  addon?: boolean;
  qty: number;
  /** Canonical unit: g ml oz mg kg lb l cup serving slice piece pcs can bottle bowl pack clove stalk scoop tbsp tsp. */
  unit: string;
  /** No quantity was typed, so 100 g is only a guess. */
  predicted: boolean;
}

export interface ParsedAmount {
  grams: number;
  unit?: { amount: number; label: Text };
}

interface Lang {
  separators: string[];
  /** Separators that mean "with": the food after them is an add-on. */
  withSep: string[];
  units: Record<string, string>;
  stop: string[];
  articles: string[];
  vague: string[];
  numbers: Record<string, number>;
  of: string[];
}

const EN: Lang = {
  separators: [' and ', ' with ', ' w/ ', ', ', ',', ' & ', ';', ' plus ', '\n', '\r\n'],
  withSep: [' with ', ' w/ '],
  units: {
    grams: 'g', gram: 'g', gr: 'g',
    milliliters: 'ml', milliliter: 'ml', millilitres: 'ml', millilitre: 'ml', mls: 'ml',
    liters: 'l', liter: 'l', litres: 'l', litre: 'l',
    ounces: 'oz', ounce: 'oz',
    milligrams: 'mg', milligram: 'mg',
    kilograms: 'kg', kilogram: 'kg', kgs: 'kg',
    pounds: 'lb', pound: 'lb', lbs: 'lb',
    cups: 'cup', servings: 'serving', slices: 'slice', pieces: 'piece',
    cans: 'can', bottles: 'bottle', bowls: 'bowl', packs: 'pack', cloves: 'clove', stalks: 'stalk', scoops: 'scoop',
    tablespoons: 'tbsp', tablespoon: 'tbsp', tbsps: 'tbsp', teaspoons: 'tsp', teaspoon: 'tsp', tsps: 'tsp',
    pc: 'pcs',
  },
  stop: [
    'fresh', 'frozen', 'raw', 'cooked', 'grilled', 'fried', 'boiled', 'baked', 'roasted', 'dried', 'organic',
    'tiny', 'very', 'small', 'medium', 'normal', 'regular', 'large', 'big', 'huge', 'extra', 'xl',
    'generous', 'heaping', 'loaded', 'some', 'little', 'bit', 'few', 'couple',
    'handful', 'dash', 'pinch', 'dollop', 'splash', 'drizzle', 'portion', 'serving',
  ],
  articles: ['a', 'an', 'one'],
  vague: ['some', 'portion', 'little', 'bit', 'few', 'couple', 'handful', 'dash', 'pinch', 'dollop', 'splash', 'drizzle'],
  numbers: { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5 },
  of: ['of'],
};

const UK: Lang = {
  separators: [' і ', ' та ', ' з ', ' зі ', ' із ', ' й ', ', ', ',', ' & ', ';', ' плюс ', '\n', '\r\n'],
  withSep: [' з ', ' зі ', ' із '],
  units: {
    г: 'g', гр: 'g', грам: 'g', грама: 'g', грами: 'g', грамів: 'g',
    мл: 'ml', мілілітр: 'ml', мілілітри: 'ml', мілілітрів: 'ml',
    л: 'l', літр: 'l', літри: 'l', літрів: 'l',
    унція: 'oz', унції: 'oz', унцій: 'oz',
    мг: 'mg', міліграм: 'mg', міліграми: 'mg', міліграмів: 'mg',
    кг: 'kg', кілограм: 'kg', кілограми: 'kg', кілограмів: 'kg',
    фунт: 'lb', фунти: 'lb', фунтів: 'lb',
    чашка: 'cup', чашки: 'cup', чашок: 'cup', склянка: 'cup', склянки: 'cup', склянок: 'cup', стакан: 'cup', стакани: 'cup',
    порція: 'serving', порції: 'serving', порцій: 'serving',
    скибка: 'slice', скибки: 'slice', скибок: 'slice', скибочка: 'slice', скибочки: 'slice', слайс: 'slice', слайси: 'slice',
    шматок: 'piece', шматки: 'piece', шматків: 'piece', шматочок: 'piece', шматочки: 'piece',
    шт: 'pcs', штука: 'pcs', штуки: 'pcs', штук: 'pcs',
    банка: 'can', банки: 'can', банок: 'can', пляшка: 'bottle', пляшки: 'bottle', пляшок: 'bottle',
    миска: 'bowl', миски: 'bowl', мисок: 'bowl', тарілка: 'bowl', тарілки: 'bowl', тарілок: 'bowl', пачка: 'pack', пачки: 'pack', пачок: 'pack', упаковка: 'pack', упаковки: 'pack',
    ложка: 'tbsp', ложки: 'tbsp', ложок: 'tbsp', 'столова ложка': 'tbsp', 'столові ложки': 'tbsp', 'ст.л': 'tbsp', 'ст.ложка': 'tbsp',
    'чайна ложка': 'tsp', 'чайні ложки': 'tsp', 'ч.л': 'tsp', 'ч.ложка': 'tsp',
    зубчик: 'clove', зубчики: 'clove', зубчиків: 'clove',
    стебло: 'stalk', стебла: 'stalk', стебел: 'stalk',
    совок: 'scoop', совки: 'scoop', мірка: 'scoop', мірки: 'scoop',
  },
  stop: [
    'свіжий', 'свіжа', 'свіже', 'свіжі', 'заморожений', 'заморожена', 'заморожене', 'заморожені',
    'сирий', 'сира', 'сире', 'сирі', 'варений', 'варена', 'варене', 'варені',
    'смажений', 'смажена', 'смажене', 'смажені', 'печений', 'печена', 'печене', 'печені',
    'сушений', 'сушена', 'сушене', 'сушені', 'органічний', 'органічна', 'органічне', 'органічні',
    'маленький', 'маленька', 'маленьке', 'маленькі', 'малий', 'мала', 'мале', 'малі',
    'середній', 'середня', 'середнє', 'середні', 'великий', 'велика', 'велике', 'великі',
    'дуже', 'трохи', 'трішки', 'свіжо', 'домашній', 'домашня', 'домашнє', 'домашні', 'extra', 'xl',
  ],
  articles: ['один', 'одна', 'одне', 'одну'],
  vague: ['трохи', 'порція', 'шматочок', 'дрібка', 'кілька', 'декілька', 'жменя', 'крапля', 'крапелька'],
  numbers: { два: 2, дві: 2, три: 3, чотири: 4, "п'ять": 5, шість: 6, сім: 7, вісім: 8, "дев'ять": 9, десять: 10, пів: 0.5, півтори: 1.5, півтора: 1.5 },
  of: ['з', 'із', 'зі'],
};

const CANON = ['g', 'ml', 'oz', 'mg', 'kg', 'lb', 'l', 'cup', 'serving', 'slice', 'piece', 'pcs', 'can', 'bottle', 'bowl', 'pack', 'clove', 'stalk', 'scoop', 'tbsp', 'tsp'];

interface Config {
  /** Splits a text at every separator, keeping the separators (capture group). */
  sep: RegExp;
  withSep: Set<string>;
  units: Map<string, string>;
  stop: Set<string>;
  articles: Set<string>;
  vague: Set<string>;
  numbers: Map<string, number>;
  of: Set<string>;
  glued: RegExp;
  quantity: RegExp;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function build(lang: 'en' | 'uk'): Config {
  const order = lang === 'uk' ? [EN, UK] : [UK, EN];
  const units = new Map<string, string>(CANON.map((c) => [c, c]));
  const numbers = new Map<string, number>();
  for (const l of order) {
    for (const [k, v] of Object.entries(l.units)) units.set(k, v);
    for (const [k, v] of Object.entries(l.numbers)) numbers.set(k, v);
  }
  const words = [...units.keys()].sort((a, b) => b.length - a.length).map(esc).join('|');
  const short = 'g|ml|oz|mg|kg|lb|l|pcs|pc|г|мл|мг|кг|л|шт';
  return {
    sep: new RegExp(
      '(' +
        [...new Set([...EN.separators, ...UK.separators])]
          .sort((a, b) => b.length - a.length)
          .map(esc)
          .join('|') +
        ')',
      'iu',
    ),
    withSep: new Set([...EN.withSep, ...UK.withSep]),
    units,
    stop: new Set([...EN.stop, ...UK.stop]),
    articles: new Set([...EN.articles, ...UK.articles]),
    vague: new Set([...EN.vague, ...UK.vague]),
    numbers,
    of: new Set([...EN.of, ...UK.of]),
    // "20g", "200мл"
    glued: new RegExp(`^(\\d+(?:[.,]\\d+)?)(${short})\\.?$`, 'iu'),
    // a number followed by a unit word anywhere ("rice 20 g tomatoes 2 pcs")
    quantity: new RegExp(`(?<![\\p{L}\\d.,])\\d+(?:[.,]\\d+)?\\s*(?:${words})(?![\\p{L}])`, 'giu'),
  };
}

const CONFIGS: Record<'en' | 'uk', Config> = { en: build('en'), uk: build('uk') };
const NUMBER = /^(\d+(?:[.,]\d+)?)$/;
const num = (s: string) => parseFloat(s.replace(',', '.'));

/** Parse a meal description into foods with quantities. */
export function parseDescription(text: string, lang: 'en' | 'uk' = 'en'): ParsedItem[] {
  const cfg = CONFIGS[lang];
  // a decimal comma is not a separator: "0,5 л молока"; typographic apostrophes → '
  const trimmed = text.trim().replace(/(\d),(\d)/g, '$1.$2').replace(/[’ʼ`]/g, "'");
  if (!trimmed) return [];
  // split keeps the separators (odd positions) so that "кава з молоком" knows the milk is an add-on
  const parts = trimmed.split(cfg.sep);
  const out: ParsedItem[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    const addon = i > 0 && cfg.withSep.has(parts[i - 1].toLowerCase());
    if (!parts[i]?.trim()) continue;
    for (const piece of splitMulti(parts[i].trim(), cfg)) {
      const item = parseSegment(piece.trim(), cfg, addon);
      if (item) out.push(item);
    }
  }
  return out;
}

/**
 * Several quantities in one segment without separators: "rice 20g tomatoes 2 pcs" → "rice 20g", "tomatoes 2 pcs";
 * "20g rice 30g tomato" → "20g rice", "30g tomato".
 */
function splitMulti(segment: string, cfg: Config): string[] {
  const hits = [...segment.matchAll(cfg.quantity)];
  if (hits.length <= 1) return [segment];
  const leading = hits[0].index === 0;
  const cuts = hits.slice(leading ? 1 : 0, leading ? undefined : -1).map((h) => (leading ? h.index! : h.index! + h[0].length));
  const out: string[] = [];
  let from = 0;
  for (const c of cuts) {
    out.push(segment.slice(from, c));
    from = c;
  }
  out.push(segment.slice(from));
  return out.filter((x) => x.trim());
}

function parseSegment(segment: string, cfg: Config, addon = false): ParsedItem | null {
  const words = mergeUnitPairs(segment.split(/\s+/).filter(Boolean), cfg);
  if (!words.length) return null;

  let qty = 100;
  let unit = 'g';
  let typed = false;
  /** The unit was not typed ("кава 200"): a drink is then in ml. */
  let implicitUnit = true;
  const unitOf = (w: string) => cfg.units.get(w.toLowerCase().replace(/\.$/, ''));

  // 1. quantity at the start: "20g chicken", "20 g chicken", "2 eggs", "a banana", "a slice of bread", "два яйця"
  const first = words[0].toLowerCase();
  const glued = words[0].match(cfg.glued);
  if (glued) {
    qty = num(glued[1]);
    unit = unitOf(glued[2]) ?? 'g';
    typed = true;
    implicitUnit = false;
    words.shift();
  } else if (NUMBER.test(first) || cfg.numbers.has(first)) {
    qty = NUMBER.test(first) ? num(first) : cfg.numbers.get(first)!;
    typed = true;
    words.shift();
    const u = words.length > 1 ? unitOf(words[0]) : undefined;
    if (u) {
      unit = u;
      implicitUnit = false;
      words.shift();
    } else {
      unit = 'pcs'; // "2 eggs": a count of the food itself
      implicitUnit = false;
    }
  } else if (words.length > 1 && cfg.units.has(first) && !(cfg.units.get(first)! in WEIGHT_G)) {
    // "склянка молока", "a cup of rice", "slice of bread": one of the unit
    qty = 1;
    unit = cfg.units.get(first)!;
    typed = true;
    implicitUnit = false;
    words.shift();
  } else if (cfg.articles.has(first) && words.length > 1) {
    qty = 1;
    typed = true;
    words.shift();
    const u = words.length > 1 ? unitOf(words[0]) : undefined;
    if (u) {
      unit = u; // "a slice of bread", "one cup of rice"
      words.shift();
    } else unit = 'pcs'; // "a banana"
    implicitUnit = false;
  }

  // 2. "of" and vague amounts ("some", "a bit of")
  if (words.length >= 2 && cfg.of.has(words[0].toLowerCase())) words.shift();
  if (words.length >= 2 && cfg.vague.has(words[0].toLowerCase())) {
    words.shift();
    if (words.length >= 2 && cfg.of.has(words[0].toLowerCase())) words.shift();
  }
  if (!words.length) return null;

  // 3. quantity at the end: "rice 20g", "rice 20 g", "рис 200"
  if (words.length >= 2) {
    const last = words[words.length - 1];
    const before = words[words.length - 2];
    const endGlued = last.match(cfg.glued);
    if (endGlued) {
      qty = num(endGlued[1]);
      unit = unitOf(endGlued[2]) ?? 'g';
      typed = true;
      implicitUnit = false;
      words.pop();
    } else if (NUMBER.test(before) && unitOf(last)) {
      qty = num(before);
      unit = unitOf(last)!;
      typed = true;
      implicitUnit = false;
      words.length -= 2;
    } else if (NUMBER.test(last) && !typed) {
      qty = num(last);
      unit = 'g'; // lone trailing number = grams (ml for a drink)
      typed = true;
      words.pop();
    }
  } else if (cfg.glued.test(words[0])) {
    const m = words[0].match(cfg.glued)!;
    qty = num(m[1]);
    unit = unitOf(m[2]) ?? 'g';
    typed = true;
    implicitUnit = false;
    words.pop();
  }
  if (!words.length) return null;

  // 4. which food: the basic-foods dictionary first (with the typed words, then without stop words)
  const typedWords = words.join(' ');
  const lowered = words.map((w) => normText(w)).filter(Boolean);
  const hit = matchBasicWords(lowered) ?? matchBasicWords(lowered.filter((w) => !cfg.stop.has(w)));
  const basic: BasicFood | undefined = hit?.entry;
  let token: string;
  let name: string;
  if (hit && basic) {
    // the group label and the search term are the dictionary's base form, in the language the user typed
    // a multi-word term typed as such keeps its words ("chicken breast", "бурий рис"); a single word goes to its base form
    const base = hit.term.includes(' ') ? hit.term : hit.cyr ? basic.uk[0] : basic.en[0];
    token = base.charAt(0).toUpperCase() + base.slice(1);
    name = base;
  } else {
    token = typedWords.charAt(0).toUpperCase() + typedWords.slice(1);
    name = normalizeName(typedWords, cfg);
  }

  if (!typed) {
    const guess = (addon ? basic?.add : undefined) ?? basic?.typ;
    if (guess) {
      qty = guess[0];
      unit = guess[1];
    } else {
      qty = 100;
      unit = 'g';
    }
  } else if (basic?.liquid && unit === 'g' && implicitUnit) unit = 'ml';
  if (basic?.liquid && !typed && unit === 'g') unit = 'ml';
  const item: ParsedItem = { token, name, typed: normalizeName(typedWords, cfg), qty, unit, predicted: !typed };
  if (basic) item.basic = basic.key;
  if (addon) item.addon = true;
  return item;
}

/** "столова ложка" is one unit made of two words. */
function mergeUnitPairs(words: string[], cfg: Config): string[] {
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const pair = i + 1 < words.length ? `${words[i]} ${words[i + 1]}`.toLowerCase() : '';
    if (pair && cfg.units.has(pair)) {
      out.push(pair);
      i++;
    } else out.push(words[i]);
  }
  return out;
}

/** Lower case, English plural endings off the last word, stop words (fresh, raw, small…) removed. */
function normalizeName(name: string, cfg: Config): string {
  const lower = name.toLowerCase().trim().replace(/[.,!?]+$/, '');
  const parts = lower.split(' ');
  const last = parts[parts.length - 1];
  if (/^[a-z]+$/.test(last)) {
    parts[parts.length - 1] =
      last.endsWith('ies') && last.length > 4
        ? last.slice(0, -3) + 'y'
        : last.endsWith('ves') && last.length > 4
          ? last.slice(0, -3) + 'f'
          : last.endsWith('oes') && last.length > 4
            ? last.slice(0, -2)
            : /(ches|shes|xes)$/.test(last)
              ? last.slice(0, -2)
              : last.endsWith('s') && !last.endsWith('ss') && last.length > 3
                ? last.slice(0, -1)
                : last;
  }
  const kept = parts.filter((w) => !cfg.stop.has(w));
  return (kept.length ? kept : parts).join(' ');
}

// ---------- amounts ----------

const WEIGHT_G: Record<string, number> = { g: 1, ml: 1, oz: 28.3495, mg: 0.001, kg: 1000, lb: 453.592, l: 1000 };

/** Grams (or ml) per unit when the food has no matching portion of its own. */
const FALLBACK_G: Record<string, number> = {
  cup: 240, tbsp: 15, tsp: 5, slice: 30, can: 330, bottle: 500, bowl: 250, pack: 100, clove: 5, stalk: 40, scoop: 30, piece: 100, pcs: 100, serving: 100,
};

const PORTION_LABEL: Record<string, RegExp> = {
  cup: /^cup/i,
  tbsp: /^(tbsp|tablespoon)/i,
  tsp: /^(tsp|teaspoon)/i,
  slice: /^slice/i,
  can: /^can\b/i,
  bottle: /bottle/i,
  bowl: /bowl/i,
  pack: /^(pack|package|packet)/i,
  clove: /clove/i,
  stalk: /stalk/i,
  scoop: /^scoop/i,
  piece: /^(piece|pieces|item|unit|each|whole|medium|large|small)\b/i,
  serving: /^serving/i,
};
PORTION_LABEL['pcs'] = PORTION_LABEL['piece'];

export const isWeightUnit = (unit: string) => unit in WEIGHT_G;

const COUNT_UNITS = new Set(['piece', 'pcs', 'serving']);

/** Portion labels that are never "one piece" of a food. */
const NOT_A_PIECE =
  /^(cup|tbsp|tablespoon|tsp|teaspoon|oz|fl oz|quart|pint|gallon|packet|pkg|package|bag|can|bottle|box|jar|container|serving|slice|cubic|stick|lb|pound|ml|dl|liter|litre|g\b|yield|unit \(yield|pat|dash|pinch|drop|nlea)/i;
/** Wording of a "normal" piece, best first (medium before large before anything else). */
const PIECE_ORDER = [/^(1 )?medium\b/i, /\bmedium\b/i, /^(each|piece|unit|item|whole|fruit|regular|one)\b/i, /^large\b/i, /\blarge\b/i, /^small\b/i];

/** The food's own portion for a unit word (cup, slice, piece…); undefined when it has none. */
export function portionFor(food: Food, unit: string, hint: BasicFood | undefined = basicByFoodId(food.id)): Portion | undefined {
  const usable = food.portions.filter((p) => !/NLEA/i.test(p.label.en));
  if (COUNT_UNITS.has(unit)) {
    if (unit === 'serving') {
      const named = usable.find((p) => /^serving/i.test(p.label.en));
      if (named) return named;
    }
    const pieces = usable.filter((p) => !NOT_A_PIECE.test(p.label.en));
    // what the dictionary says one piece is ("large" for an egg)
    if (hint?.pc) {
      const re = new RegExp(hint.pc, 'i');
      const own = pieces.find((p) => re.test(p.label.en));
      if (own) return own;
    }
    for (const re of PIECE_ORDER) {
      const p = pieces.find((x) => re.test(x.label.en));
      if (p) return p;
    }
    if (pieces.length) return pieces[0];
    // "a serving": the first natural portion, even a cup
    return unit === 'serving' && !hint?.g ? usable[0] : undefined;
  }
  const re = PORTION_LABEL[unit];
  if (!re) return undefined;
  const all = usable.filter((p) => re.test(p.label.en));
  // "slice, thin" / "cup, chopped" lose against the plain or regular portion
  return (
    all.find((p) => p.label.en.toLowerCase().trim() === unit) ??
    all.find((p) => /regular|medium|average/i.test(p.label.en)) ??
    all.find((p) => !/thin|small|mini|snack|large|extra|chopped|packed|crushed|whipped|dry/i.test(p.label.en)) ??
    all[0]
  );
}

/** What "qty unit" of a food means in grams, using the food's own portions where it has them. */
export function amountForParsed(food: Food, qty: number, unit: string): ParsedAmount {
  const w = WEIGHT_G[unit];
  if (w !== undefined) return { grams: qty * w };
  const hint = basicByFoodId(food.id);
  let p = portionFor(food, unit, hint);
  if (!p && COUNT_UNITS.has(unit) && !hint?.g) {
    // "2 хліба" → slices, "2 кави" → cups: what the dictionary counts this food in
    const countAs = hint?.typ?.[1];
    const as = countAs && !COUNT_UNITS.has(countAs) && !(countAs in WEIGHT_G) ? countAs : hint?.liquid ? 'cup' : undefined;
    if (as) p = portionFor(food, as, hint);
  }
  if (p) return { grams: (qty * p.g) / p.amount, unit: { amount: qty, label: p.label } };
  if (COUNT_UNITS.has(unit) && hint?.g) return { grams: qty * hint.g };
  return { grams: qty * (FALLBACK_G[unit] ?? 100) };
}
