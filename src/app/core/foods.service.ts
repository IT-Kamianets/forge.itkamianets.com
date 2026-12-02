import { Injectable, computed, inject, signal } from '@angular/core';
import { basicBoosts, liquidIds, normText, stemWord } from './basic-foods';
import { ParsedAmount, ParsedItem, amountForParsed } from './describe';
import { I18n } from './i18n.service';
import { Food, Nutrients, Portion, Text } from './models';

export interface UsdaFile {
  keys: string[];
  cats: string[];
  foods: [id: string, name: string, cat: number, values: (number | null)[], portions: [number, number, string][]][];
}

export interface UkFile {
  names: Record<string, string>;
  units: Record<string, string>;
  cats: Record<string, string>;
}

export interface SearchHit {
  food: Food;
  score: number;
}

/** One food of a described meal: the food and what the typed amount means in grams for it. */
export interface DescribeCandidate {
  food: Food;
  amount: ParsedAmount;
}

/** Words of a name, lower case, each with its stem. */
interface Words {
  w: string[];
  s: string[];
  /** The whole normalised name. */
  text: string;
}

const wordsOfText = (text: string): Words => {
  const w = text.split(' ').filter(Boolean);
  return { w, s: w.map(stemWord), text };
};

interface Row {
  food: Food;
  en: Words;
  uk: Words;
}

/** Typed words that mean the same as the wording of the names ("варений" = "приготований"). */
const SYNONYMS: Record<string, string[]> = {
  варен: ['приготован'],
  відварен: ['приготован'],
  готов: ['приготован'],
  boiled: ['cooked'],
};

interface Token {
  /** The typed word and its stem, plus synonyms. */
  alts: { raw: string; stem: string }[];
}

const tokenOf = (w: string): Token => {
  const stem = stemWord(w);
  const alts = [{ raw: w, stem }];
  for (const syn of SYNONYMS[stem] ?? []) alts.push({ raw: syn, stem: stemWord(syn) });
  return { alts };
};

/** Index of the first word of the name the token matches (as a prefix of the word or of its stem); -1 if none. */
const findWord = (tok: Token, words: Words): number => {
  for (let j = 0; j < words.w.length; j++)
    for (const a of tok.alts) if (words.s[j].startsWith(a.stem) || words.w[j].startsWith(a.raw)) return j;
  return -1;
};

const isExact = (tok: Token, words: Words, j: number) => tok.alts.some((a) => words.s[j] === a.stem || words.w[j] === a.raw);

const CONNECTORS = new Set(['з', 'із', 'зі', 'і', 'та', 'й', 'with', 'and', 'of', 'the', 'a']);

/** Names nobody looks for first: baby food, restaurant and school-lunch records. */
const SKIP_FIRST = /^(babyfood|baby food|restaurant|school lunch)\b|^[A-Z][A-Z' ]{3,},/;

/** Clean short display names for the 18 common foods used in the demo dataset. */
const CLEAN_UK: Record<string, string> = {
  S171287: 'Яйце куряче',
  S172688: 'Цільнозерновий хліб',
  F328637: 'Сир чеддер',
  S173904: 'Вівсяні пластівці',
  F746778: 'Молоко 2%',
  S173944: 'Банан',
  F330137: 'Йогурт грецький 0%',
  S171688: 'Яблуко',
  S171477: 'Куряча грудка, запечена',
  S168878: 'Рис білий, варений',
  S170457: 'Помідор',
  F2346406: 'Огірок',
  S171413: 'Оливкова олія',
  S167818: 'Свиняча корейка',
  S170686: 'Гречка варена',
  S170440: 'Картопля варена',
  F2346384: 'Сир кисломолочний',
  S172458: 'Арахісова паста',
};

const CLEAN_EN: Record<string, string> = {
  S171287: 'Egg',
  S172688: 'Whole-wheat bread',
  F328637: 'Cheddar cheese',
  S173904: 'Oats, dry',
  F746778: 'Milk 2%',
  S173944: 'Banana',
  F330137: 'Greek yogurt, nonfat',
  S171688: 'Apple',
  S171477: 'Chicken breast, roasted',
  S168878: 'White rice, cooked',
  S170457: 'Tomato',
  F2346406: 'Cucumber',
  S171413: 'Olive oil',
  S167818: 'Pork loin',
  S170686: 'Buckwheat, cooked',
  S170440: 'Potato, boiled',
  F2346384: 'Cottage cheese',
  S172458: 'Peanut butter',
};

const JUNK_UK = [
  /\s*\([^)]*USDA[^)]*\)/gi,
  /,\s*(?:сир(?:е|ий|а|і)|свіж(?:е|ий|а|і)|бройлери? або (?:фритюрні|смажен[аеіий])|середнє за рік|промислового виробництва|лише м['’]ясо|звичайні та швидкого приготування|не збагачен[іийа]|збагачен[іийа]|з доданими вітамінами[^,]*|для салатів або готування|пісна частина й жир|великі або дрібні зерна|м['’]якоть|без солі|ціле,\s*сире,\s*свіже|червоні,\s*стиглі)(?=,|$|\s*\()/gi,
];

const JUNK_EN = [
  /\s*\(Includes foods for USDA[^)]*\)/gi,
  /,\s*(?:raw|fresh|broilers or fryers|year round average|commercially prepared|meat only|regular and quick|not fortified|unenriched|enriched|with added vitamin[^,]*|salad or cooking|separable lean and fat|large or small curd|flesh|without salt)(?=,|$|\s*\()/gi,
];

function cleanUsda(raw: string, rules: RegExp[], lang: 'uk' | 'en'): string {
  let s = raw;
  for (const r of rules) s = s.replace(r, '');
  s = s.replace(/\s*,\s*,+/g, ', ').replace(/,\s*$/, '').replace(/\s{2,}/g, ' ').trim();
  if (lang === 'uk') {
    s = s.replace(/^Олія,\s+([а-яіїєґ]+(?:ова|ева|яна|на))(?=,|$|\s*\()/i, (_, adj: string) => `${adj[0].toUpperCase()}${adj.slice(1)} олія`);
  } else {
    s = s.replace(/^Oil,\s+(olive|sunflower|sesame|canola|coconut|soybean|palm|corn|peanut|avocado|flaxseed)(?=,|$|\s*\()/i, (_, k: string) => `${k[0].toUpperCase()}${k.slice(1)} oil`);
  }
  return s || raw;
}

/** Built-in USDA base plus the user's own foods, recipes and saved Open Food Facts products. */
@Injectable({ providedIn: 'root' })
export class FoodsService {
  private readonly i18n = inject(I18n);
  private usda = new Map<string, Food>();
  private index: Row[] = [];

  readonly loaded = signal(false);
  /** User foods (mine, recipe, off) — persisted by DataService. */
  readonly userFoods = signal<Food[]>([]);
  private readonly userMap = computed(() => new Map(this.userFoods().map((f) => [f.id, f])));

  async load(): Promise<void> {
    if (this.loaded()) return;
    const [data, uk] = await Promise.all([
      fetch('data/usda.json').then((r) => r.json() as Promise<UsdaFile>),
      fetch('data/usda_uk.json')
        .then((r) => (r.ok ? (r.json() as Promise<UkFile>) : null))
        .catch(() => null),
    ]);
    this.loadFrom(data, uk);
  }

  /** Build the base from already parsed files (load() fetches them; the unit tests read them from disk). */
  loadFrom(data: UsdaFile, uk: UkFile | null) {
    if (this.loaded()) return;
    const names = uk?.names ?? {};
    const units = uk?.units ?? {};
    const cats: Text[] = data.cats.map((c) => ({ en: c, uk: uk?.cats[c] ?? c }));
    const liquid = liquidIds();
    for (const [id, en, cat, values, portions] of data.foods) {
      const n: Nutrients = {};
      data.keys.forEach((k, i) => (n[k] = values[i]));
      const rawUk = names[id] ?? en;
      const ukName = CLEAN_UK[id] ?? cleanUsda(rawUk, JUNK_UK, 'uk');
      const food: Food = {
        id,
        name: { en, uk: ukName },
        source: 'usda',
        category: cats[cat],
        n,
        portions: portions.map(([g, amount, label]) => ({ g, amount, label: { en: label, uk: units[label] ?? label } })),
      };
      // drinks of the basic-foods dictionary are measured in ml
      if (liquid.has(id)) food.liquid = true;
      this.usda.set(id, food);
      this.index.push({ food, en: wordsOfText(normText(en)), uk: wordsOfText(normText(rawUk)) });
    }
    this.loaded.set(true);
  }

  food(id: string): Food | undefined {
    // reading `loaded` makes everything that looks foods up refresh once the base is in
    return this.userMap().get(id) ?? (this.loaded() ? this.usda.get(id) : undefined);
  }

  /** Clean display name for UI (strips noisy USDA qualifiers while keeping raw `name.en` intact for search). */
  displayName(f: Food, lang: 'en' | 'uk'): string {
    if (lang === 'uk') return f.name.uk;
    if (f.source !== 'usda') return f.name.en;
    return CLEAN_EN[f.id] ?? cleanUsda(f.name.en, JUNK_EN, 'en');
  }

  upsertUserFood(food: Food) {
    this.userFoods.update((list) => [...list.filter((f) => f.id !== food.id), food]);
  }

  removeUserFood(id: string) {
    this.userFoods.update((list) => list.filter((f) => f.id !== id));
  }

  /**
   * Every typed word must start a word of the name (or of its stem) in either language.
   * Ranked by: the basic-foods dictionary (exact term first, terms the query is the beginning of next), the user's
   * own foods, how often a food was used, where the words stand in the name, shorter names.
   */
  search(query: string, usage: Record<string, number>, limit = 60): SearchHit[] {
    const q = normText(query);
    if (!q) return [];
    const words = q.split(' ');
    // "кава з молоком": connecting words are not part of a name (unless that is all there is)
    const content = words.filter((w) => !CONNECTORS.has(w));
    const toks = (content.length ? content : words).map(tokenOf);
    const lang = this.i18n.lang();
    const boosts = basicBoosts(q);
    const babyAsked = /baby|дитяч/.test(q);
    const found = new Map<string, SearchHit>();

    const consider = (food: Food, en: Words, uk: Words) => {
      const [main, other] = lang === 'uk' ? [uk, en] : [en, uk];
      let score = 0;
      for (const tok of toks) {
        const j = findWord(tok, main);
        if (j >= 0) {
          score += j === 0 ? 30 : j === 1 ? 15 : 5;
          if (isExact(tok, main, j)) score += 10;
          continue;
        }
        const k = findWord(tok, other);
        if (k < 0) return; // a typed word is in neither name
        score += k === 0 ? 14 : 6;
        if (isExact(tok, other, k)) score += 4;
      }
      score += boosts.get(food.id) ?? 0;
      if (food.source !== 'usda') {
        score += 40;
        // the user named a food exactly like the query: that is what they mean
        if (main.s.length === toks.length && toks.every((tok) => main.s.some((x) => tok.alts.some((a) => a.stem === x)))) score += 60;
      }
      score += Math.min(60, (usage[food.id] ?? 0) * 10);
      if (main.w.length <= toks.length + 1) score += 10;
      score -= main.text.length * 0.15;
      if (food.source === 'usda') {
        if (food.id.startsWith('F')) score += 4; // Foundation records: everyday foods
        if (/, raw\b/.test(food.name.en.toLowerCase())) score += 3;
        if (!babyAsked && SKIP_FIRST.test(food.name.en)) score -= 40;
      }
      found.set(food.id, { food, score });
    };

    for (const f of this.userFoods()) {
      consider(f, wordsOfText(normText(f.name.en + ' ' + (f.brand ?? ''))), wordsOfText(normText(f.name.uk + ' ' + (f.brand ?? ''))));
    }
    for (const row of this.index) consider(row.food, row.en, row.uk);

    // dictionary foods whose names do not contain the typed word ("вівсянка" → "Cereals, oats…") still count
    for (const [id, boost] of boosts) {
      if (found.has(id)) continue;
      const food = this.usda.get(id);
      if (food) found.set(id, { food, score: boost + Math.min(60, (usage[id] ?? 0) * 10) });
    }
    return [...found.values()].sort((a, b) => b.score - a.score).slice(0, limit);
  }

  /**
   * Foods for one item of a described meal ("2 яйця" → egg), best first, each with what the typed amount means for
   * that food. The first candidate is the one to put on the plate; the rest are replacements.
   */
  describeCandidates(item: ParsedItem, usage: Record<string, number>, limit = 5): DescribeCandidate[] {
    const look = (text: string) => this.search(text, usage, 40).map((h) => h.food);
    let list = look(item.name);
    // the user's own recipe or food named (almost) like the typed words beats the dictionary's stand-in ("тарілка борщу" → "Борщ український")
    const own = this.closeOwn(item, usage);
    if (!list.length) {
      // none contains every word: try the longest words one by one
      for (const w of item.name.split(' ').sort((a, b) => b.length - a.length)) {
        list = look(w);
        if (list.length) break;
      }
    }
    if (own.length) list = [...own, ...list.filter((f) => !own.includes(f))];
    return list.slice(0, limit).map((food) => ({ food, amount: amountForParsed(food, item.qty, item.unit) }));
  }

  /**
   * Own foods and recipes whose name matches the typed words very closely: every typed word is a word of the name's
   * main part (what stands before "з / with…", numbers aside) and that part has at most one extra word
   * ("борщ" ~ "Борщ український з яловичиною", but not "Яйце по-селянськи" for "яйце"). Fewest extra words first, then most used.
   */
  private closeOwn(item: ParsedItem, usage: Record<string, number>): Food[] {
    const typed = normText(item.typed ?? item.name)
      .split(' ')
      .filter((w) => w && !CONNECTORS.has(w));
    if (!typed.length) return [];
    const toks = typed.map(tokenOf);
    const found: { food: Food; extra: number }[] = [];
    for (const food of this.userFoods()) {
      if (food.source !== 'mine' && food.source !== 'recipe') continue;
      let best = Infinity;
      for (const text of [food.name.uk, food.name.en]) {
        const all = normText(text).split(' ').filter(Boolean);
        const cut = all.findIndex((w) => CONNECTORS.has(w));
        const core = wordsOfText((cut < 0 ? all : all.slice(0, cut)).filter((w) => !/^\d+$/.test(w)).join(' '));
        if (core.w.length > toks.length + 1) continue;
        if (toks.every((tok) => core.w.some((w, j) => tok.alts.some((a) => core.s[j] === a.stem || w === a.raw)))) best = Math.min(best, core.w.length - toks.length);
      }
      if (best < Infinity) found.push({ food, extra: best });
    }
    return found.sort((a, b) => a.extra - b.extra || (usage[b.food.id] ?? 0) - (usage[a.food.id] ?? 0)).map((x) => x.food);
  }

  /** Grams and display unit choices for a food: grams first, then its portions. */
  units(food: Food): Portion[] {
    return food.portions;
  }
}

// ---------- food emoji ----------

const EMOJI: [RegExp, string][] = [
  [/coffee|кава|espresso/, '☕'],
  [/\btea\b|чай/, '🍵'],
  [/beer|пиво|wine|вино|vodka|горілк|whisk|alcohol/, '🍷'],
  [/juice|сік|nectar|нектар/, '🧃'],
  [/milk|молоко|kefir|кефір/, '🥛'],
  [/yogurt|йогурт/, '🥣'],
  [/cheese| сир | сир кисломол| бринз| моцарел/, '🧀'],
  [/ egg | eggs | egg,| яйц/, '🥚'],
  [/butter|масло вершк/, '🧈'],
  [/ oil| олія/, '🫒'],
  [/chicken|курк|курин|turkey|індич|poultry|duck|качк/, '🍗'],
  [/beef|яловичин|veal|телятин|steak|стейк/, '🥩'],
  [/pork|свинин|ham|шинк|bacon|бекон|sausage|ковбас|сосиск|frankfurter/, '🥓'],
  [/lamb|баранин/, '🍖'],
  [/salmon|лосос|tuna|тунець|fish| риб|cod|тріск|herring|оселед|mackerel|скумбр|trout|форел/, '🐟'],
  [/shrimp|кревет|crab|краб|lobster|омар|squid|кальмар/, '🦐'],
  [/rice| рис/, '🍚'],
  [/pasta|spaghetti|макарон|noodle|локшин/, '🍝'],
  [/bread|хліб|bagel|бейгл|bun|булк|toast|тост/, '🍞'],
  [/oat|вівс|cereal|сніданок|granola|гранол|muesli|мюслі/, '🥣'],
  [/buckwheat|гречк|barley|ячм|millet|пшон|quinoa|кіноа|bulgur|булгур/, '🌾'],
  [/potato|картопл/, '🥔'],
  [/tomato|помідор|томат/, '🍅'],
  [/cucumber|огір/, '🥒'],
  [/carrot|морква/, '🥕'],
  [/broccoli|брокол|cabbage|капуст|lettuce|салат|spinach|шпинат|kale/, '🥬'],
  [/pepper|перець/, '🫑'],
  [/onion|цибул|garlic|часник/, '🧅'],
  [/mushroom|гриб|печериц/, '🍄'],
  [/corn|кукурудз/, '🌽'],
  [/bean|квасол|lentil|сочевиц|pea\b|горох|chickpea|нут|soy|со[яє]/, '🫘'],
  [/apple|яблук/, '🍎'],
  [/banana|банан/, '🍌'],
  [/orange|апельсин|mandarin|мандарин|tangerine/, '🍊'],
  [/lemon|лимон|lime|лайм/, '🍋'],
  [/grape|виноград/, '🍇'],
  [/strawberr|полуниц|raspberr|малин|cherr|вишн|черешн/, '🍓'],
  [/blueberr|лохин|чорниц/, '🫐'],
  [/peach|персик|apricot|абрикос|plum|слив/, '🍑'],
  [/pear|груш/, '🍐'],
  [/melon|диня|watermelon|кавун/, '🍉'],
  [/avocado|авокадо/, '🥑'],
  [/nut|горіх|almond|мигдал|peanut|арахіс|cashew|кешью|walnut|seed|насінн/, '🥜'],
  [/chocolate|шоколад|cocoa|какао/, '🍫'],
  [/cake|торт|cookie|печиво|pastry|тістечк|muffin|кекс|donut|пончик|pie|пиріг/, '🍰'],
  [/candy|цукерк|sugar|цукор|honey| мед |jam|варення|syrup|сироп/, '🍯'],
  [/ice cream|морозиво/, '🍦'],
  [/pizza|піц/, '🍕'],
  [/burger|бургер|sandwich|сендвіч/, '🍔'],
  [/soup|суп|борщ|broth|бульйон/, '🍲'],
  [/ salt | сіль |spice|прянощ| herb|зелень/, '🧂'],
  [/protein|протеїн|whey|сироватк/, '💪'],
  [/ water | вода /, '💧'],
];

export function foodEmoji(food: Food | undefined, fallbackName = ''): string {
  if (food?.emoji) return food.emoji;
  if (food?.source === 'recipe') return '🍳';
  // English USDA names are the most regular, so try them first
  const texts = food ? [food.name.en, food.name.uk] : [fallbackName];
  for (const raw of texts) {
    // pad Cyrillic words with spaces so short stems ("сир") don't match inside "сирі"
    const text = ' ' + raw.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
    for (const [re, e] of EMOJI) if (re.test(text)) return e;
  }
  return '🍽️';
}

/** The emoji a food typed as `name` will show once saved (same rule as everywhere else: `foodEmoji` on the saved food). */
export function draftEmoji(name: Text, source?: Food['source']): string {
  return foodEmoji({ name, source } as Food);
}
