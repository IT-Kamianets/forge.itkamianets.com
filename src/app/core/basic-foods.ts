/**
 * Curated dictionary of everyday foods ("basic foods"): Ukrainian and English names with case forms and
 * synonyms mapped to the right USDA record (cooked/ready variant for grains, pasta, legumes, meat and brewed
 * drinks). Used by the search ranking (FoodsService.search) and by the Describe parser (describe.ts).
 *
 * Every USDA id below is verified against `public/data/usda.json` (see basic-foods.spec.ts).
 */

export interface BasicFood {
  key: string;
  /** Ukrainian terms; the first one is the base (nominative) form shown as a label. */
  uk: string[];
  /** English terms; the first one is the base form. */
  en: string[];
  /** USDA ids, the default pick first, then variants (best first). */
  ids: string[];
  /** A drink: shown and logged in ml. */
  liquid?: boolean;
  /** Regex (on the English portion label) of the portion that means "one piece" of this food. */
  pc?: string;
  /** Grams of one piece when the record has no usable piece portion. */
  g?: number;
  /** Amount to assume when the user typed no amount ("кава", "банан"): [qty, canonical unit]. */
  typ?: [number, string];
  /** Amount to assume when the food comes after "with / з" without an amount ("кава з молоком"). */
  add?: [number, string];
}

// ---------- text normalisation and stemming ----------

/** Lower case, apostrophes dropped, anything but letters, digits, % and . turned into one space. */
export const normText = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[’'`ʼ]/g, '')
    .replace(/[^\p{L}\p{N}%.]+/gu, ' ')
    .trim();

// Ukrainian noun/adjective endings, longest first. The stem keeps at least 3 letters.
const UK_ENDINGS = [
  'ями', 'ами', 'ові', 'еві', 'ого', 'ому', 'ими', 'ою', 'єю', 'ею', 'ям', 'ам', 'ах', 'ях', 'ом', 'ем', 'єм', 'ів', 'їв',
  'ий', 'ій', 'ої', 'их', 'ім', 'а', 'я', 'у', 'ю', 'е', 'є', 'о', 'и', 'і', 'ї', 'ь',
].sort((a, b) => b.length - a.length);

const CYRILLIC = /[Ѐ-ӿ]/;

/** Crude stem: Ukrainian case endings or English plural off ("рису" → "рис", "яйця" → "яйц", "eggs" → "egg"). */
export function stemWord(w: string): string {
  if (w.length < 4) return w;
  if (CYRILLIC.test(w)) {
    for (const e of UK_ENDINGS) if (w.endsWith(e) && w.length - e.length >= 3) return w.slice(0, -e.length);
    return w;
  }
  if (!/^[a-z]+$/.test(w)) return w;
  if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
  if (/(ches|shes|xes|oes|sses)$/.test(w) && w.length > 4) return w.slice(0, -2);
  if (w.endsWith('s') && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}

/** Normalised words of a phrase. */
export const wordsOf = (s: string): string[] => normText(s).split(' ').filter(Boolean);

// ---------- lookup ----------

interface Term {
  entry: BasicFood;
  /** The term as written. */
  text: string;
  cyr: boolean;
  words: string[];
  stems: string[];
  /** Sorted stems: two phrases with the same bag of stems are the same term. */
  key: string;
}

let TERMS: Term[] | null = null;
let EXACT: Map<string, Term> | null = null;
/** Every word of every term: a typed word that is one of them is complete ("кава"), not the start of another word ("кавун"). */
let KNOWN: Set<string> | null = null;
let BY_ID: Map<string, BasicFood> | null = null;

function compile() {
  TERMS = [];
  EXACT = new Map();
  KNOWN = new Set();
  BY_ID = new Map();
  for (const entry of BASIC_FOODS) {
    for (const text of [...entry.uk, ...entry.en]) {
      const words = wordsOf(text);
      const stems = words.map(stemWord);
      const term: Term = { entry, text, cyr: CYRILLIC.test(text), words, stems, key: [...stems].sort().join(' ') };
      TERMS.push(term);
      for (const w of words) KNOWN.add(w);
      EXACT.set(term.key, term); // a later entry wins on identical terms ("апельсиновий сік" is more specific than "сік")
    }
    for (const id of entry.ids) {
      const known = BY_ID.get(id);
      // the entry that knows how to count this food in pieces wins
      if (!known || (!known.pc && !known.g && (entry.pc || entry.g))) BY_ID.set(id, entry);
    }
  }
}

export interface BasicMatch {
  entry: BasicFood;
  /** The matched term, as written in the dictionary. */
  term: string;
  /** Ukrainian (Cyrillic) term or English. */
  cyr: boolean;
}

/** The dictionary entry whose term equals the text (same words, any case form, any word order). */
export function lookupBasic(text: string): BasicMatch | undefined {
  if (!TERMS) compile();
  const stems = wordsOf(text).map(stemWord);
  if (!stems.length) return undefined;
  const t = EXACT!.get([...stems].sort().join(' '));
  return t && { entry: t.entry, term: t.text, cyr: t.cyr };
}

/**
 * Like lookupBasic for a phrase that may carry extra words: the whole phrase first, then shorter runs of words
 * ("червоний болгарський перець" → "болгарський перець").
 */
export function matchBasicWords(words: string[]): BasicMatch | undefined {
  for (let size = words.length; size >= 1; size--) {
    for (let start = 0; start + size <= words.length; start++) {
      const m = lookupBasic(words.slice(start, start + size).join(' '));
      if (m) return m;
    }
  }
  return undefined;
}

/** The dictionary entry that lists a USDA id (piece hints, liquid flag). */
export function basicByFoodId(id: string): BasicFood | undefined {
  if (!BY_ID) compile();
  return BY_ID!.get(id);
}

/**
 * Ranking boosts for a search query: an exact dictionary term gives its ids 100, 92, 84…; a term that the typed
 * words are the beginning of ("греч" → "гречка") gives 55, 50, 45….
 */
export function basicBoosts(query: string): Map<string, number> {
  if (!TERMS) compile();
  const out = new Map<string, number>();
  const words = wordsOf(query);
  if (!words.length || normText(query).length < 2) return out;
  const stems = words.map(stemWord);
  const exact = EXACT!.get([...stems].sort().join(' '));
  const put = (ids: string[], base: number, step: number) =>
    ids.forEach((id, i) => out.set(id, Math.max(out.get(id) ?? 0, Math.max(20, base - step * i))));
  if (exact) put(exact.entry.ids, 100, 8);
  for (const t of TERMS!) {
    if (t === exact || words.length > t.words.length) continue;
    // a complete word has to match the stem; only a word that is not in the dictionary may be the beginning of one
    const same = (w: string, i: number) =>
      KNOWN!.has(w) ? t.stems[i] === stems[i] : t.stems[i].startsWith(stems[i]) || t.words[i].startsWith(w);
    if (words.every((w, i) => same(w, i))) put(t.entry.ids, 55, 5);
  }
  return out;
}

/** Ids of every dictionary food that is a drink. */
export function liquidIds(): Set<string> {
  return new Set(BASIC_FOODS.filter((b) => b.liquid).flatMap((b) => b.ids));
}

// ---------- the dictionary ----------

export const BASIC_FOODS: BasicFood[] = [
  // Egg, whole, raw, fresh
  { key: 'egg', uk: ['яйце', 'яйця', 'яєць', 'яйцем', 'яєчко', 'яйко'], en: ['egg', 'eggs'], ids: ['S171287', 'S173424', 'S173423', 'S172187'], pc: '^large$', g: 50, typ: [1, 'pcs'] },
  // Egg, whole, cooked, hard-boiled
  { key: 'egg-boiled', uk: ['варене яйце', 'яйце варене', 'яйця варені', 'круте яйце', 'яйце круто', 'яйце всмятку'], en: ['boiled egg', 'hard boiled egg', 'hard-boiled egg', 'boiled eggs'], ids: ['S173424'], pc: '^large$', g: 50, typ: [1, 'pcs'] },
  // Egg, whole, cooked, fried
  { key: 'egg-fried', uk: ['смажене яйце', 'яєчня', 'глазунья', 'смажені яйця'], en: ['fried egg', 'fried eggs', 'sunny side up'], ids: ['S173423'], pc: '^large$', g: 46, typ: [2, 'pcs'] },
  // Egg, whole, cooked, scrambled
  { key: 'scrambled', uk: ['яєчня бовтанка', 'яєчня-бовтанка', 'яйця бовтанка', 'скремблі'], en: ['scrambled eggs', 'scrambled egg'], ids: ['S172187'], typ: [150, 'g'] },
  // Egg, whole, cooked, omelet
  { key: 'omelet', uk: ['омлет', 'омлету'], en: ['omelet', 'omelette'], ids: ['S172185'], typ: [150, 'g'] },
  // Egg, white, raw, fresh
  { key: 'egg-white', uk: ['яєчний білок', 'білок яйця', 'білок яєчний'], en: ['egg white', 'egg whites'], ids: ['S172183'], g: 33, typ: [2, 'pcs'] },
  // Egg, yolk, raw, fresh
  { key: 'egg-yolk', uk: ['жовток', 'жовтки', 'яєчний жовток'], en: ['egg yolk', 'egg yolks', 'yolk'], ids: ['S172184'], g: 17, typ: [1, 'pcs'] },
  // Rice, white, long-grain, regular, enriched, cooked
  { key: 'rice', uk: ['рис', 'рису', 'рисом', 'рисі', 'рисова каша', 'рис білий', 'білий рис', 'рис варений', 'варений рис', 'рис приготований'], en: ['rice', 'white rice', 'cooked rice', 'boiled rice'], ids: ['S168878', 'S168935'] },
  // Rice, brown, long-grain, cooked (Includes foods for USDA's Food Distri
  { key: 'rice-brown', uk: ['бурий рис', 'коричневий рис', 'рис бурий', 'рис коричневий'], en: ['brown rice'], ids: ['S169704'] },
  // Rice, white, long-grain, regular, raw, enriched
  { key: 'rice-raw', uk: ['сирий рис', 'рис сирий', 'рис сухий', 'сухий рис', 'рис крупа', 'рис у крупі', 'рис непроварений'], en: ['raw rice', 'dry rice', 'uncooked rice'], ids: ['S168877'] },
  // Buckwheat groats, roasted, cooked
  { key: 'buckwheat', uk: ['гречка', 'гречки', 'гречку', 'гречкою', 'гречана каша', 'гречана крупа', 'каша гречана', 'гречка варена', 'гречка відварена'], en: ['buckwheat', 'buckwheat groats', 'buckwheat porridge', 'kasha'], ids: ['S170686'] },
  // Buckwheat groats, roasted, dry
  { key: 'buckwheat-raw', uk: ['гречка сира', 'гречка суха', 'гречка крупа', 'сира гречка', 'суха гречка', 'гречана крупа суха'], en: ['raw buckwheat', 'dry buckwheat'], ids: ['S170685'] },
  // Cereals, oats, regular and quick, unenriched, cooked with water (inclu
  { key: 'oats', uk: ['вівсянка', 'вівсянки', 'вівсянку', 'вівсянкою', 'вівсяна каша', 'каша вівсяна', 'вівсяні пластівці', 'вівсяна'], en: ['oatmeal', 'porridge', 'oat porridge', 'cooked oats', 'oats cooked'], ids: ['S173905'] },
  // Oats (Includes foods for USDA's Food Distribution Program)
  { key: 'oats-dry', uk: ['вівсяні пластівці сухі', 'пластівці вівсяні', 'геркулес', 'вівсяні висівки'], en: ['rolled oats', 'oats', 'dry oats', 'oat flakes', 'dry oatmeal'], ids: ['S169705'] },
  // Cereals ready-to-eat, granola, homemade
  { key: 'muesli', uk: ['мюслі', 'гранола'], en: ['muesli', 'granola'], ids: ['S171646'] },
  // Millet, cooked
  { key: 'millet', uk: ['пшоно', 'пшона', 'пшоняна каша', 'пшоняна'], en: ['millet', 'millet porridge'], ids: ['S168871'] },
  // Bulgur, cooked
  { key: 'bulgur', uk: ['булгур', 'булгуру'], en: ['bulgur', 'bulghur'], ids: ['S170287'] },
  // Couscous, cooked
  { key: 'couscous', uk: ['кускус', 'кускусу'], en: ['couscous'], ids: ['S169700'] },
  // Quinoa, cooked
  { key: 'quinoa', uk: ['кіноа', 'кіноа варена'], en: ['quinoa'], ids: ['S168917'] },
  // Barley, pearled, cooked
  { key: 'barley', uk: ['перловка', 'перлова крупа', 'перлова каша', 'ячмінна крупа', 'ячмінь'], en: ['barley', 'pearl barley', 'pearled barley'], ids: ['S170285'] },
  // Cereals, CREAM OF WHEAT, regular (10 minute), cooked with water, witho
  { key: 'semolina', uk: ['манка', 'манна крупа', 'манна каша', 'манної'], en: ['semolina', 'cream of wheat'], ids: ['S171657'] },
  // Cereals, corn grits, white, regular and quick, enriched, cooked with w
  { key: 'corn-grits', uk: ['кукурудзяна каша', 'кукурудзяна крупа', 'мамалиґа', 'мамалига', 'кукурудзяна'], en: ['corn grits', 'polenta', 'grits'], ids: ['S171655'] },
  // Pasta, cooked, enriched, without added salt
  { key: 'pasta', uk: ['макарони', 'макаронів', 'макаронами', 'паста', 'пасти', 'пасту', 'спагеті', 'вермішель', 'локшина', 'локшини', 'рожки', 'фузілі', 'пенне', 'макарони варені', 'варені макарони'], en: ['pasta', 'spaghetti', 'macaroni', 'noodles', 'penne', 'fusilli', 'cooked pasta', 'boiled pasta'], ids: ['S169737', 'S168928'] },
  // Pasta, dry, enriched
  { key: 'pasta-raw', uk: ['макарони сухі', 'сухі макарони', 'макарони сирі', 'паста суха', 'спагеті сухі'], en: ['dry pasta', 'raw pasta', 'uncooked pasta', 'dry spaghetti'], ids: ['S169736'] },
  // Noodles, egg, enriched, cooked
  { key: 'egg-noodles', uk: ['яєчна локшина', 'локшина яєчна'], en: ['egg noodles'], ids: ['S169732'] },
  // Rice noodles, cooked
  { key: 'rice-noodles', uk: ['рисова локшина', 'фунчоза'], en: ['rice noodles'], ids: ['S168914'] },
  // Bread, white wheat
  { key: 'bread', uk: ['хліб', 'хліба', 'хлібом', 'хлібові', 'батон', 'булка', 'булки', 'булку', 'тост', 'тосту', 'скибка хліба', 'білий хліб'], en: ['bread', 'white bread', 'toast', 'slice of bread', 'loaf'], ids: ['S167532', 'S172686', 'S172688', 'S172684'], typ: [1, 'slice'] },
  // Bread, rye
  { key: 'bread-rye', uk: ['житній хліб', 'чорний хліб', 'хліб житній', 'хліб чорний', 'бородинський'], en: ['rye bread', 'black bread'], ids: ['S172684'], typ: [1, 'slice'] },
  // Bread, whole-wheat, commercially prepared
  { key: 'bread-whole', uk: ['цільнозерновий хліб', 'хліб цільнозерновий', 'хліб з цільного зерна', 'цільнозерновий'], en: ['whole wheat bread', 'wholemeal bread', 'whole grain bread', 'brown bread'], ids: ['S172688'], typ: [1, 'slice'] },
  // Bread, pita, white, enriched
  { key: 'pita', uk: ['лаваш', 'піта', 'пита'], en: ['pita', 'pita bread', 'lavash'], ids: ['S174915'], typ: [1, 'pcs'] },
  // Rolls, hamburger or hotdog, plain
  { key: 'bun', uk: ['булочка', 'булочки', 'булочку', 'бургерна булка'], en: ['bun', 'roll', 'bread roll', 'hamburger bun'], ids: ['S172796', 'S172793'], typ: [1, 'pcs'] },
  // Bread, french or vienna (includes sourdough)
  { key: 'baguette', uk: ['багет', 'багета', 'французький багет'], en: ['baguette', 'french bread'], ids: ['S172675'], typ: [40, 'g'] },
  // Croissants, butter
  { key: 'croissant', uk: ['круасан', 'круасани', 'круасана'], en: ['croissant', 'croissants'], ids: ['S174987'], typ: [1, 'pcs'] },
  // Bagels, plain, enriched, with calcium propionate (includes onion, popp
  { key: 'bagel', uk: ['бейгл', 'бейгли'], en: ['bagel', 'bagels'], ids: ['S174899'] },
  // Tortillas, ready-to-bake or -fry, flour, without added calcium
  { key: 'tortilla', uk: ['тортилья', 'тортилья пшенична', 'коржик'], en: ['tortilla', 'wrap'], ids: ['S173242'], typ: [1, 'pcs'] },
  // Crackers, saltines, whole wheat (includes multi-grain)
  { key: 'crackers', uk: ['крекер', 'крекери', 'крекерів', 'хлібці', 'галети'], en: ['crackers', 'cracker', 'crispbread'], ids: ['S167942'] },
  // Pancakes, plain, prepared from recipe
  { key: 'pancakes', uk: ['млинці', 'млинець', 'млинців', 'оладки', 'оладки з борошна', 'панкейки', 'панкейк'], en: ['pancakes', 'pancake'], ids: ['S175009'], typ: [2, 'pcs'] },
  // Waffle, plain, frozen, ready-to-heat, microwave
  { key: 'waffles', uk: ['вафлі', 'вафля', 'вафель'], en: ['waffles', 'waffle'], ids: ['S167519'], typ: [1, 'pcs'] },
  // Cookies, chocolate chip, commercially prepared, regular, lower fat
  { key: 'cookies', uk: ['печиво', 'печива', 'печивом', 'кукіс', 'кукіси'], en: ['cookies', 'cookie', 'biscuits', 'biscuit'], ids: ['S172715'], g: 16, typ: [2, 'pcs'] },
  // Cake, sponge, commercially prepared
  { key: 'cake', uk: ['торт', 'торта', 'тістечко', 'тістечка', 'пиріг', 'пирога', 'кекс', 'кексу', 'бісквіт'], en: ['cake', 'pie', 'pastry', 'muffin'], ids: ['S172706'] },
  // Candies, milk chocolate
  { key: 'chocolate', uk: ['шоколад', 'шоколаду', 'шоколадом', 'шоколадка', 'шоколадки', 'шоколадку', 'молочний шоколад'], en: ['chocolate', 'milk chocolate', 'chocolate bar'], ids: ['S167587'], typ: [25, 'g'] },
  // Candies, semisweet chocolate
  { key: 'dark-chocolate', uk: ['чорний шоколад', 'гіркий шоколад'], en: ['dark chocolate'], ids: ['S167976', 'S170273'] },
  // Candies, hard
  { key: 'candy', uk: ['цукерки', 'цукерка', 'цукерку', 'цукерок', 'карамель', 'льодяник'], en: ['candy', 'candies', 'sweets'], ids: ['S167990'] },
  // Sugars, granulated
  { key: 'sugar', uk: ['цукор', 'цукру', 'цукром', 'цукрові'], en: ['sugar', 'white sugar', 'granulated sugar'], ids: ['F746784'], add: [5, 'g'] },
  // Honey
  { key: 'honey', uk: ['мед', 'меду', 'медом', 'меді'], en: ['honey'], ids: ['S169640'], add: [10, 'g'] },
  // Jams and preserves
  { key: 'jam', uk: ['варення', 'джем', 'джему', 'джемом', 'конфітюр', 'повидло'], en: ['jam', 'jelly', 'preserves'], ids: ['S169641'], add: [20, 'g'] },
  // Ice creams, vanilla
  { key: 'ice-cream', uk: ['морозиво', 'морозива', 'морозивом', 'пломбір'], en: ['ice cream', 'ice-cream'], ids: ['S167575'], typ: [80, 'g'] },
  // Cocoa, dry powder, unsweetened
  { key: 'cocoa', uk: ['какао', 'какао порошок', 'какао-порошок'], en: ['cocoa', 'cocoa powder'], ids: ['S169593'], add: [5, 'g'] },
  // Peanut butter, creamy
  { key: 'peanut-butter', uk: ['арахісова паста', 'арахісове масло', 'арахісова'], en: ['peanut butter'], ids: ['F2262072'], add: [15, 'g'] },
  // Chocolate-flavored hazelnut spread
  { key: 'nutella', uk: ['шоколадна паста', 'нутелла'], en: ['nutella', 'chocolate spread', 'hazelnut spread'], ids: ['S168000'], add: [15, 'g'] },
  // Milk, whole, 3.25% milkfat, with added vitamin D
  { key: 'milk', uk: ['молоко', 'молока', 'молоком', 'молоці', 'молочко'], en: ['milk', 'whole milk', 'cow milk'], ids: ['F746782', 'F746778', 'F746776', 'F746772'], liquid: true, typ: [200, 'ml'], add: [30, 'ml'] },
  // Milk, nonfat, fluid, with added vitamin A and vitamin D (fat free or s
  { key: 'milk-skim', uk: ['знежирене молоко', 'молоко знежирене', 'нежирне молоко', 'молоко 0'], en: ['skim milk', 'nonfat milk', 'fat free milk'], ids: ['F746776'], liquid: true, typ: [200, 'ml'], add: [30, 'ml'] },
  // Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin
  { key: 'milk-2', uk: ['молоко 2.5', 'молоко 2,5', 'молоко 2', 'молоко 1.5', 'молоко 1,5', 'молоко 1', 'молоко маложирне'], en: ['2% milk', 'low fat milk', 'lowfat milk', 'reduced fat milk'], ids: ['F746778', 'F746772'], liquid: true, typ: [200, 'ml'], add: [30, 'ml'] },
  // Milk, chocolate, fluid, commercial, reduced fat, with added vitamin A 
  { key: 'milk-choc', uk: ['шоколадне молоко', 'молоко шоколадне'], en: ['chocolate milk'], ids: ['S170880'], liquid: true, typ: [200, 'ml'] },
  // Cream, fluid, light (coffee cream or table cream)
  { key: 'cream', uk: ['вершки', 'вершків', 'вершками', 'вершки 10', 'вершки 20'], en: ['cream', 'coffee cream', 'light cream', 'half and half'], ids: ['S170857', 'S171255'], liquid: true, typ: [30, 'ml'], add: [20, 'ml'] },
  // Cream, fluid, heavy whipping
  { key: 'whipping-cream', uk: ['вершки 33', 'вершки жирні', 'вершки для збивання', 'збиті вершки'], en: ['whipping cream', 'heavy cream', 'heavy whipping cream'], ids: ['S170859'], liquid: true, typ: [30, 'ml'], add: [20, 'ml'] },
  // Kefir, lowfat, plain, LIFEWAY
  { key: 'kefir', uk: ['кефір', 'кефіру', 'кефіром', 'кефірі'], en: ['kefir'], ids: ['S170904'], liquid: true, typ: [200, 'ml'] },
  // Yogurt, plain, whole milk
  { key: 'yogurt', uk: ['йогурт', 'йогурту', 'йогуртом', 'йогурти', 'йогурті', 'натуральний йогурт'], en: ['yogurt', 'yoghurt', 'plain yogurt', 'natural yogurt'], ids: ['S171284', 'F2647437', 'S170886'], typ: [150, 'g'] },
  // Yogurt, Greek, plain, whole milk
  { key: 'greek-yogurt', uk: ['грецький йогурт', 'йогурт грецький'], en: ['greek yogurt', 'greek yoghurt'], ids: ['F2259794', 'F330137'], typ: [150, 'g'] },
  // Milk, buttermilk, fluid, cultured, lowfat
  { key: 'ryazhenka', uk: ['ряжанка', 'ряжанки', 'простокваша', 'кисле молоко', 'кисломолочний напій'], en: ['buttermilk', 'fermented milk', 'cultured milk'], ids: ['S170874'], liquid: true, typ: [200, 'ml'] },
  // Cheese, cottage, lowfat, 2% milkfat
  { key: 'cottage', uk: ['сир кисломолочний', 'кисломолочний сир', 'сир зернистий', 'творог', 'творогу', 'творогом', 'домашній сир', 'сир домашній', 'зернистий сир'], en: ['cottage cheese', 'curd', 'curd cheese', 'farmer cheese'], ids: ['F328841', 'S172179'], typ: [150, 'g'] },
  // Cheese, cheddar
  { key: 'cheese', uk: ['сир', 'сиру', 'сиром', 'сири', 'сирі', 'твердий сир', 'сир твердий', 'чедар', 'гауда', 'голландський'], en: ['cheese', 'cheddar', 'hard cheese', 'gouda'], ids: ['F328637', 'S171241', 'F746767'], typ: [1, 'slice'], add: [20, 'g'] },
  // Cheese, mozzarella, low moisture, part-skim
  { key: 'mozzarella', uk: ['моцарела', 'моцарели', 'моцарелою'], en: ['mozzarella'], ids: ['S171244', 'S170845'] },
  // Cheese, parmesan, grated
  { key: 'parmesan', uk: ['пармезан', 'пармезану'], en: ['parmesan', 'parmigiano'], ids: ['F325036'], add: [10, 'g'] },
  // Cheese, feta, whole milk, crumbled
  { key: 'feta', uk: ['бринза', 'бринзи', 'фета', 'фети', 'бринзою'], en: ['feta', 'brynza'], ids: ['F2259796'] },
  // Cheese, cream
  { key: 'cream-cheese', uk: ['вершковий сир', 'крем-сир', 'крем сир', 'філадельфія', 'сир вершковий'], en: ['cream cheese', 'philadelphia'], ids: ['S173418'], add: [20, 'g'] },
  // Cheese, pasteurized process, American, vitamin D fortified
  { key: 'processed-cheese', uk: ['плавлений сир', 'сир плавлений'], en: ['processed cheese', 'american cheese', 'cheese slice'], ids: ['F325198'], typ: [1, 'slice'] },
  // Cheese, ricotta, whole milk
  { key: 'ricotta', uk: ['рикота', 'рікота'], en: ['ricotta'], ids: ['F746766'] },
  // Cream, sour, full fat
  { key: 'sour-cream', uk: ['сметана', 'сметани', 'сметаною', 'сметану'], en: ['sour cream', 'smetana'], ids: ['F2346387', 'S171256'], typ: [30, 'g'], add: [20, 'g'] },
  // Butter, salted
  { key: 'butter', uk: ['масло вершкове', 'вершкове масло', 'масло', 'масла', 'маслом', 'маслі'], en: ['butter'], ids: ['S173410', 'S173430'], typ: [10, 'g'], add: [10, 'g'] },
  // Soy milk, unsweetened, plain, shelf stable
  { key: 'soy-milk', uk: ['соєве молоко', 'молоко соєве', 'соєвого молока'], en: ['soy milk', 'soymilk'], ids: ['F1999630'], liquid: true, typ: [200, 'ml'] },
  // Beverages, almond milk, unsweetened, shelf stable
  { key: 'almond-milk', uk: ['мигдальне молоко', 'молоко мигдальне'], en: ['almond milk'], ids: ['S174832'], liquid: true, typ: [200, 'ml'] },
  // Oat milk, unsweetened, plain, refrigerated
  { key: 'oat-milk', uk: ['вівсяне молоко', 'молоко вівсяне'], en: ['oat milk', 'oat drink'], ids: ['F2257046'], liquid: true, typ: [200, 'ml'] },
  // Chicken, broilers or fryers, breast, meat only, cooked, roasted
  { key: 'chicken', uk: ['курка', 'курки', 'куркою', 'курку', 'курятина', 'курятини', 'куряче м\'ясо', 'куряче філе', 'курячі груди', 'куряча грудка', 'куряче', 'філе курки', 'грудка', 'груди', 'гриль курка', 'курка варена', 'курка запечена', 'курка відварена'], en: ['chicken', 'chicken breast', 'chicken meat', 'chicken fillet', 'grilled chicken', 'cooked chicken'], ids: ['S171477', 'S171054', 'S172388', 'S172375'], typ: [150, 'g'] },
  // Chicken, broilers or fryers, thigh, meat only, cooked, roasted
  { key: 'chicken-thigh', uk: ['курячі стегна', 'куряче стегно', 'стегно курки', 'стегна курки', 'стегенця'], en: ['chicken thigh', 'chicken thighs'], ids: ['S172388'], typ: [120, 'g'] },
  // Chicken, broilers or fryers, breast, meat and skin, raw
  { key: 'chicken-raw', uk: ['сира курка', 'курка сира', 'куряче філе сире', 'сире куряче філе', 'сирі курячі груди'], en: ['raw chicken', 'raw chicken breast'], ids: ['S171474'], typ: [150, 'g'] },
  // Chicken, liver, all classes, cooked, simmered
  { key: 'chicken-liver', uk: ['куряча печінка', 'печінка куряча', 'курячої печінки'], en: ['chicken liver'], ids: ['S171061'] },
  // Turkey, all classes, breast, meat and skin, cooked, roasted
  { key: 'turkey', uk: ['індичка', 'індички', 'індичку', 'індичатина', 'філе індички', 'індиче м\'ясо'], en: ['turkey', 'turkey breast'], ids: ['S171492', 'S174519', 'S171506'], typ: [150, 'g'] },
  // Beef, round, top round steak, boneless, separable lean only, trimmed t
  { key: 'beef', uk: ['яловичина', 'яловичини', 'яловичиною', 'яловичину', 'говядина', 'говядини', 'телятина', 'м\'ясо яловиче', 'яловиче м\'ясо', 'стейк', 'стейка', 'біфштекс'], en: ['beef', 'steak', 'beef steak', 'veal', 'roast beef'], ids: ['S168649', 'S168616'], typ: [150, 'g'] },
  // Beef, ground, 85% lean meat / 15% fat, patty, cooked, pan-broiled
  { key: 'ground-beef', uk: ['яловичий фарш', 'фарш яловичий', 'фарш', 'фаршу', 'мелена яловичина', 'мінс', 'яловичого фаршу', 'фарш з яловичини'], en: ['ground beef', 'minced beef', 'mince', 'beef mince', 'hamburger meat'], ids: ['S174033', 'S171793'], typ: [150, 'g'] },
  // Pork, fresh, loin, whole, separable lean and fat, cooked, roasted
  { key: 'pork', uk: ['свинина', 'свинини', 'свининою', 'свинину', 'свиняче м\'ясо', 'м\'ясо свиняче', 'свиняча відбивна', 'відбивна'], en: ['pork', 'pork chop', 'pork loin', 'pork meat'], ids: ['S167821', 'S167820'], typ: [150, 'g'] },
  // Pork, ground, 84% lean / 16% fat, cooked, crumbles
  { key: 'pork-ground', uk: ['свинячий фарш', 'фарш свинячий', 'змішаний фарш', 'фарш змішаний'], en: ['ground pork', 'minced pork'], ids: ['S169192'], typ: [150, 'g'] },
  // Pork, cured, bacon, cooked, baked
  { key: 'bacon', uk: ['бекон', 'бекону', 'беконом', 'шпик', 'сало', 'сала'], en: ['bacon', 'bacon strips'], ids: ['S167914', 'F749420'], typ: [2, 'slice'] },
  // Ham, sliced, pre-packaged, deli meat (96%fat free, water added)
  { key: 'ham', uk: ['шинка', 'шинки', 'шинкою', 'шинку', 'окорок'], en: ['ham', 'sliced ham'], ids: ['F332397', 'F746952'], typ: [2, 'slice'] },
  // Frankfurter, beef, unheated
  { key: 'sausage', uk: ['ковбаса', 'ковбаси', 'ковбасою', 'ковбасу', 'сосиска', 'сосиски', 'сосисок', 'сосиску', 'сардельки', 'сарделька', 'сервелат', 'ковбаса варена', 'варена ковбаса', 'докторська'], en: ['sausage', 'sausages', 'hot dog', 'frankfurter', 'bologna', 'wiener'], ids: ['F323121', 'S172013'], typ: [2, 'pcs'] },
  // Salami, Italian, pork and beef, dry, sliced, 50% less sodium
  { key: 'salami', uk: ['салямі', 'салямі ковбаса', 'копчена ковбаса', 'копчена'], en: ['salami', 'pepperoni'], ids: ['S172966'], typ: [30, 'g'] },
  // Lamb, composite of trimmed retail cuts, separable lean and fat, trimme
  { key: 'lamb', uk: ['баранина', 'баранини', 'бараниною', 'баранину', 'ягня', 'ягнятина', 'баранячий'], en: ['lamb', 'mutton'], ids: ['S172480'], typ: [150, 'g'] },
  // Beef, variety meats and by-products, liver, cooked, braised
  { key: 'liver', uk: ['печінка', 'печінки', 'печінкою', 'печінку', 'яловича печінка', 'печінка яловича'], en: ['liver', 'beef liver'], ids: ['S168626'], typ: [100, 'g'] },
  // Fish, salmon, Atlantic, farmed, cooked, dry heat
  { key: 'salmon', uk: ['лосось', 'лосося', 'лососем', 'сьомга', 'сьомги', 'сьомгою', 'сьомгу', 'лососева', 'червона риба', 'форель', 'форелі'], en: ['salmon', 'salmon fillet', 'trout'], ids: ['S175168', 'S171998'], typ: [150, 'g'] },
  // Fish, tuna, light, canned in water, drained solids
  { key: 'tuna', uk: ['тунець', 'тунця', 'тунцем', 'тунця консервований', 'консервований тунець', 'тунець консервований', 'тунець у власному соку'], en: ['tuna', 'canned tuna'], ids: ['F334194', 'S173708'], typ: [1, 'can'] },
  // Fish, cod, Atlantic, cooked, dry heat
  { key: 'cod', uk: ['тріска', 'тріски', 'тріскою', 'минтай', 'минтая', 'хек', 'хека', 'біла риба', 'філе білої риби', 'судак', 'судака', 'сайда'], en: ['cod', 'white fish', 'pollock', 'haddock', 'hake', 'fish fillet'], ids: ['S171956', 'S173726'], typ: [150, 'g'] },
  // Fish, cod, Atlantic, cooked, dry heat
  { key: 'fish', uk: ['риба', 'риби', 'рибою', 'рибу', 'рибне філе', 'риба варена', 'риба запечена', 'риба смажена'], en: ['fish', 'cooked fish'], ids: ['S171956', 'S175168', 'S175177'], typ: [150, 'g'] },
  // Fish, herring, Atlantic, pickled
  { key: 'herring', uk: ['оселедець', 'оселедця', 'оселедцем', 'оселедці', 'селедка', 'селедки', 'оселедець солоний'], en: ['herring', 'pickled herring'], ids: ['S175118', 'S175116'] },
  // Fish, mackerel, Atlantic, cooked, dry heat
  { key: 'mackerel', uk: ['скумбрія', 'скумбрії', 'скумбрією', 'скумбрію'], en: ['mackerel'], ids: ['S175120', 'S175119'] },
  // Fish, sardine, Atlantic, canned in oil, drained solids with bone
  { key: 'sardine', uk: ['сардина', 'сардини', 'сардин', 'шпроти', 'шпрот', 'сардини консервовані'], en: ['sardine', 'sardines', 'sprats'], ids: ['S175139'] },
  // Crustaceans, shrimp, mixed species, cooked, moist heat (may contain ad
  { key: 'shrimp', uk: ['креветки', 'креветок', 'креветками', 'креветка', 'креветку'], en: ['shrimp', 'shrimps', 'prawns', 'prawn'], ids: ['S171971', 'F2684443'], typ: [100, 'g'] },
  // Fish, surimi
  { key: 'crab-sticks', uk: ['крабові палички', 'крабові палички сурімі', 'сурімі'], en: ['crab sticks', 'surimi', 'imitation crab'], ids: ['S173702'], typ: [100, 'g'] },
  // Fish, caviar, black and red, granular
  { key: 'caviar', uk: ['ікра', 'ікри', 'ікрою', 'червона ікра', 'чорна ікра'], en: ['caviar', 'roe'], ids: ['S174188'], add: [10, 'g'] },
  // Mollusks, squid, mixed species, cooked, fried
  { key: 'squid', uk: ['кальмар', 'кальмари', 'кальмарів', 'кальмарами', 'мідії', 'мідій'], en: ['squid', 'calamari', 'mussels'], ids: ['S171982', 'S174217'] },
  // Potatoes, boiled, cooked in skin, flesh, without salt
  { key: 'potato', uk: ['картопля', 'картоплі', 'картоплю', 'картоплею', 'картопелька', 'картоплини', 'картопля варена', 'варена картопля', 'картопля відварена', 'картопля в мундирі'], en: ['potato', 'potatoes', 'boiled potato', 'boiled potatoes'], ids: ['S170438', 'S170093'], pc: 'medium|^potato', g: 170, typ: [2, 'pcs'] },
  // Potatoes, baked, flesh and skin, without salt
  { key: 'potato-baked', uk: ['запечена картопля', 'картопля запечена', 'печена картопля'], en: ['baked potato', 'roasted potato'], ids: ['S170093'], g: 173 },
  // Potatoes, mashed, home-prepared, whole milk and butter added
  { key: 'potato-mashed', uk: ['картопляне пюре', 'пюре картопляне', 'пюре'], en: ['mashed potato', 'mashed potatoes', 'puree'], ids: ['S168555'], typ: [200, 'g'] },
  // Potatoes, french fried, all types, salt not added in processing, froze
  { key: 'fries', uk: ['картопля фрі', 'фрі', 'картопля смажена', 'смажена картопля', 'картоплі фрі'], en: ['french fries', 'fries', 'chips', 'fried potatoes'], ids: ['S170118'], typ: [150, 'g'] },
  // Snacks, potato chips, plain, salted
  { key: 'chips', uk: ['чіпси', 'чіпсів', 'чіпсами', 'картопляні чіпси'], en: ['potato chips', 'crisps'], ids: ['S169677'], typ: [30, 'g'] },
  // Tomatoes, red, ripe, raw, year round average
  { key: 'tomato', uk: ['помідор', 'помідори', 'помідорів', 'помідорами', 'томат', 'томати', 'томатів', 'томатами', 'помідорка', 'помідорчик', 'черрі'], en: ['tomato', 'tomatoes', 'cherry tomatoes'], ids: ['S170457'], pc: 'medium|whole|^tomato', g: 123, typ: [1, 'pcs'] },
  // Cucumber, with peel, raw
  { key: 'cucumber', uk: ['огірок', 'огірки', 'огірків', 'огірками', 'огірочок', 'огірка', 'свіжий огірок'], en: ['cucumber', 'cucumbers'], ids: ['S168409'], g: 200, typ: [1, 'pcs'] },
  // Carrots, raw
  { key: 'carrot', uk: ['морква', 'моркви', 'морквою', 'моркву', 'морквина', 'морквини', 'морквяний', 'морква сира'], en: ['carrot', 'carrots'], ids: ['S170393', 'S170394'], pc: 'medium|^carrot', g: 61, typ: [1, 'pcs'] },
  // Onions, raw
  { key: 'onion', uk: ['цибуля', 'цибулі', 'цибулею', 'цибулю', 'цибулина', 'цибулини', 'ріпчаста цибуля'], en: ['onion', 'onions'], ids: ['S170000'], pc: 'medium', g: 110, typ: [1, 'pcs'] },
  // Onions, spring or scallions (includes tops and bulb), raw
  { key: 'green-onion', uk: ['зелена цибуля', 'цибуля зелена', 'цибуля-пір', 'порей'], en: ['green onion', 'scallion', 'spring onion', 'leek'], ids: ['S170005'] },
  // Garlic, raw
  { key: 'garlic', uk: ['часник', 'часнику', 'часником', 'зубчик часнику'], en: ['garlic'], ids: ['S169230'], g: 3, typ: [1, 'clove'] },
  // Cabbage, raw
  { key: 'cabbage', uk: ['капуста', 'капусти', 'капустою', 'капусту', 'білокачанна капуста', 'капуста білокачанна', 'капуста свіжа', 'свіжа капуста'], en: ['cabbage', 'white cabbage'], ids: ['S169975'], typ: [100, 'g'] },
  // Sauerkraut, canned, solids and liquids
  { key: 'sauerkraut', uk: ['квашена капуста', 'капуста квашена', 'квашеної капусти'], en: ['sauerkraut', 'pickled cabbage'], ids: ['S169279'] },
  // Cabbage, chinese (pe-tsai), raw
  { key: 'cabbage-peking', uk: ['пекінська капуста', 'капуста пекінська'], en: ['chinese cabbage', 'napa cabbage', 'bok choy'], ids: ['S169979', 'S168572'] },
  // Broccoli, raw
  { key: 'broccoli', uk: ['броколі', 'броколі варена', 'броколі свіжа'], en: ['broccoli'], ids: ['F747447', 'S169967'], typ: [100, 'g'] },
  // Cauliflower, raw
  { key: 'cauliflower', uk: ['цвітна капуста', 'капуста цвітна', 'цвітної капусти'], en: ['cauliflower'], ids: ['S169986', 'S170397'] },
  // Peppers, sweet, red, raw
  { key: 'pepper', uk: ['перець болгарський', 'болгарський перець', 'перець солодкий', 'солодкий перець', 'перець', 'перцю', 'перцем', 'перці'], en: ['bell pepper', 'sweet pepper', 'pepper', 'peppers', 'bell peppers'], ids: ['S170108', 'S170427'], g: 120, typ: [1, 'pcs'] },
  // Lettuce, iceberg, raw
  { key: 'salad', uk: ['салат', 'салату', 'салатом', 'листя салату', 'салат зелений', 'зелений салат', 'айсберг', 'ромен'], en: ['lettuce', 'salad greens', 'green salad', 'iceberg', 'romaine'], ids: ['F2346388', 'F2346391'], typ: [50, 'g'] },
  // Spinach, raw
  { key: 'spinach', uk: ['шпинат', 'шпинату', 'шпинатом'], en: ['spinach'], ids: ['S168462', 'S168463'] },
  // Mushrooms, white, raw
  { key: 'mushroom', uk: ['гриби', 'грибів', 'грибами', 'гриб', 'печериці', 'печериць', 'печерицями', 'шампіньйони', 'шампіньйонів', 'шампіньйон'], en: ['mushroom', 'mushrooms', 'champignon', 'champignons'], ids: ['S169251', 'S169252'], typ: [100, 'g'] },
  // Beets, raw
  { key: 'beet', uk: ['буряк', 'буряка', 'буряком', 'буряки', 'буряків', 'свекла', 'свекла варена', 'варений буряк'], en: ['beet', 'beets', 'beetroot', 'beetroots'], ids: ['S169145', 'S169146'] },
  // Squash, summer, green, zucchini, includes skin, raw
  { key: 'zucchini', uk: ['кабачок', 'кабачки', 'кабачків', 'кабачками', 'цукіні'], en: ['zucchini', 'courgette', 'squash'], ids: ['F2685568', 'S169292'], typ: [100, 'g'] },
  // Eggplant, raw
  { key: 'eggplant', uk: ['баклажан', 'баклажани', 'баклажанів', 'баклажанами'], en: ['eggplant', 'aubergine'], ids: ['S169228', 'S169229'] },
  // Pumpkin, raw
  { key: 'pumpkin', uk: ['гарбуз', 'гарбуза', 'гарбузом', 'гарбуз запечений'], en: ['pumpkin'], ids: ['S168448', 'S168449'] },
  // Corn, sweet, yellow, canned, whole kernel, drained solids
  { key: 'corn', uk: ['кукурудза', 'кукурудзи', 'кукурудзою', 'кукурудзу', 'кукурудза консервована', 'кукурудза варена', 'кукурудзяні зерна', 'качан кукурудзи'], en: ['corn', 'sweet corn', 'corn kernels', 'canned corn'], ids: ['S169214', 'S169999'], typ: [100, 'g'] },
  // Peas, green, canned, drained solids, rinsed in tap water
  { key: 'green-peas', uk: ['зелений горошок', 'горошок', 'горошку', 'горошком', 'горох', 'гороху', 'горошок консервований'], en: ['green peas', 'peas', 'canned peas'], ids: ['S170015', 'S170420'], typ: [100, 'g'] },
  // Beans, snap, green, raw
  { key: 'green-beans', uk: ['стручкова квасоля', 'квасоля стручкова', 'зелена квасоля'], en: ['green beans', 'string beans', 'snap beans'], ids: ['S169961', 'S169141'] },
  // Beans, kidney, dark red, canned, sodium added, sugar added, drained an
  { key: 'beans', uk: ['квасоля', 'квасолі', 'квасолею', 'квасолю', 'квасоля варена', 'квасоля червона', 'червона квасоля', 'біла квасоля', 'квасоля біла', 'квасоля консервована'], en: ['beans', 'kidney beans', 'white beans', 'canned beans', 'cooked beans'], ids: ['F2644289', 'S175203', 'S175194'], typ: [100, 'g'] },
  // Beans, black, canned, sodium added, drained and rinsed
  { key: 'black-beans', uk: ['чорна квасоля', 'квасоля чорна'], en: ['black beans'], ids: ['F2644285', 'S173735'] },
  // Lentils, mature seeds, cooked, boiled, without salt
  { key: 'lentils', uk: ['сочевиця', 'сочевиці', 'сочевицею', 'сочевицю', 'сочевиця варена'], en: ['lentils', 'lentil', 'cooked lentils'], ids: ['S172421'], typ: [100, 'g'] },
  // Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled,
  { key: 'chickpeas', uk: ['нут', 'нуту', 'нутом', 'нутові', 'турецький горох'], en: ['chickpeas', 'garbanzo', 'garbanzo beans', 'chickpea'], ids: ['S173757', 'F2644288'] },
  // Hummus, commercial
  { key: 'hummus', uk: ['хумус', 'хумусу', 'хумусом'], en: ['hummus', 'humus'], ids: ['F321358'], add: [30, 'g'] },
  // Tofu, raw, firm, prepared with calcium sulfate
  { key: 'tofu', uk: ['тофу', 'тофу сир'], en: ['tofu', 'bean curd'], ids: ['S172475'], typ: [100, 'g'] },
  // Tofu, raw, firm, prepared with calcium sulfate
  { key: 'soy', uk: ['соя', 'сої', 'соєві боби'], en: ['soybeans', 'soy', 'edamame'], ids: ['S172475'] },
  // Avocados, raw, all commercial varieties
  { key: 'avocado', uk: ['авокадо'], en: ['avocado', 'avocados'], ids: ['S171705'], pc: '^fruit|without skin|California', g: 150, typ: [0.5, 'pcs'] },
  // Olives, ripe, canned (small-extra large)
  { key: 'olives', uk: ['оливки', 'оливок', 'маслини', 'маслин', 'оливками'], en: ['olives', 'olive'], ids: ['S169094'], typ: [30, 'g'] },
  // Pickles, cucumber, dill or kosher dill
  { key: 'pickles', uk: ['солоні огірки', 'мариновані огірки', 'огірки солоні', 'огірки мариновані', 'квашені огірки', 'корнішони'], en: ['pickles', 'pickled cucumber', 'gherkins', 'pickle'], ids: ['F324653'], g: 65, typ: [1, 'pcs'] },
  // Celery, raw
  { key: 'celery', uk: ['селера', 'селери', 'селеру', 'стебло селери'], en: ['celery'], ids: ['F2346405'] },
  // Radishes, raw
  { key: 'radish', uk: ['редис', 'редиска', 'редиски'], en: ['radish', 'radishes'], ids: ['S169276'] },
  // Parsley, fresh
  { key: 'dill', uk: ['кріп', 'кропу', 'петрушка', 'петрушки', 'зелень', 'зелені'], en: ['parsley', 'dill', 'herbs', 'greens'], ids: ['S170416', 'S172233'], typ: [10, 'g'] },
  // Ginger root, raw
  { key: 'ginger', uk: ['імбир', 'імбиру'], en: ['ginger'], ids: ['S169231'] },
  // Sweet potato, cooked, baked in skin, flesh, without salt
  { key: 'sweet-potato', uk: ['батат', 'батата', 'бататом'], en: ['sweet potato', 'sweet potatoes', 'yam'], ids: ['S168483', 'S168482'] },
  // Bananas, raw
  { key: 'banana', uk: ['банан', 'банани', 'бананів', 'бананом', 'бананами', 'банана'], en: ['banana', 'bananas'], ids: ['S173944'], pc: '^medium|Banana Peeled|medium', g: 118, typ: [1, 'pcs'] },
  // Apples, raw, with skin (Includes foods for USDA's Food Distribution Pr
  { key: 'apple', uk: ['яблуко', 'яблука', 'яблук', 'яблуком', 'яблуку', 'яблуками', 'яблучко'], en: ['apple', 'apples'], ids: ['S171688', 'S171689'], pc: 'medium', g: 182, typ: [1, 'pcs'] },
  // Oranges, raw, all commercial varieties
  { key: 'orange', uk: ['апельсин', 'апельсини', 'апельсинів', 'апельсином', 'апельсина', 'апельсинами'], en: ['orange', 'oranges'], ids: ['S169097'], pc: '^(fruit|medium)|2-5/8', g: 131, typ: [1, 'pcs'] },
  // Tangerines, (mandarin oranges), raw
  { key: 'mandarin', uk: ['мандарин', 'мандарини', 'мандаринів', 'мандарином', 'мандаринка', 'мандаринки', 'клементин', 'клементини'], en: ['mandarin', 'mandarins', 'tangerine', 'tangerines', 'clementine', 'clementines'], ids: ['S169105'], pc: 'medium', g: 88, typ: [2, 'pcs'] },
  // Lemons, raw, without peel
  { key: 'lemon', uk: ['лимон', 'лимона', 'лимоном', 'лимони', 'лимонів', 'лайм', 'лайма'], en: ['lemon', 'lemons', 'lime'], ids: ['S167746'], g: 58, add: [10, 'g'] },
  // Grapes, red or green (European type, such as Thompson seedless), raw
  { key: 'grapes', uk: ['виноград', 'винограду', 'виноградом', 'виноградини'], en: ['grapes', 'grape'], ids: ['S174683'], typ: [100, 'g'] },
  // Strawberries, raw
  { key: 'strawberry', uk: ['полуниця', 'полуниці', 'полуницею', 'полуницю', 'суниця', 'суниці', 'суницею', 'суницю', 'клубніка', 'клубніки', 'полуничка'], en: ['strawberry', 'strawberries'], ids: ['S167762'], typ: [100, 'g'] },
  // Blueberries, raw
  { key: 'blueberry', uk: ['чорниця', 'чорниці', 'чорницею', 'чорницю', 'лохина', 'лохини', 'лохину', 'лохиною'], en: ['blueberry', 'blueberries'], ids: ['S171711'], typ: [100, 'g'] },
  // Raspberries, raw
  { key: 'raspberry', uk: ['малина', 'малини', 'малиною', 'малину'], en: ['raspberry', 'raspberries'], ids: ['S167755'], typ: [100, 'g'] },
  // Cherries, sweet, raw
  { key: 'cherry', uk: ['вишня', 'вишні', 'вишнею', 'вишню', 'черешня', 'черешні', 'черешнею', 'черешню'], en: ['cherry', 'cherries', 'sweet cherries'], ids: ['S171719', 'S173954'], typ: [100, 'g'] },
  // Peaches, yellow, raw
  { key: 'peach', uk: ['персик', 'персики', 'персиків', 'персиком', 'нектарин', 'нектарини', 'нектаринів'], en: ['peach', 'peaches', 'nectarine', 'nectarines'], ids: ['F325430', 'F327357'], pc: 'medium', g: 150, typ: [1, 'pcs'] },
  // Pears, raw, bartlett (Includes foods for USDA's Food Distribution Prog
  { key: 'pear', uk: ['груша', 'груші', 'груш', 'грушею', 'грушу'], en: ['pear', 'pears'], ids: ['S167776'], pc: 'medium', g: 178, typ: [1, 'pcs'] },
  // Plums, raw
  { key: 'plum', uk: ['слива', 'сливи', 'слив', 'сливою', 'сливу'], en: ['plum', 'plums'], ids: ['S169949'], pc: '^(fruit|2-1/8|medium)', g: 66, typ: [2, 'pcs'] },
  // Apricots, raw
  { key: 'apricot', uk: ['абрикос', 'абрикоси', 'абрикосів', 'абрикосом'], en: ['apricot', 'apricots'], ids: ['S171697'], g: 35, typ: [3, 'pcs'] },
  // Kiwifruit, green, raw
  { key: 'kiwi', uk: ['ківі'], en: ['kiwi', 'kiwifruit', 'kiwis'], ids: ['S168153'], g: 69, typ: [1, 'pcs'] },
  // Pineapple, raw
  { key: 'pineapple', uk: ['ананас', 'ананаси', 'ананасів', 'ананасом'], en: ['pineapple'], ids: ['F2346398'], typ: [100, 'g'] },
  // Watermelon, raw
  { key: 'watermelon', uk: ['кавун', 'кавуна', 'кавуном', 'кавуни'], en: ['watermelon'], ids: ['S167765'], typ: [200, 'g'] },
  // Melons, cantaloupe, raw
  { key: 'melon', uk: ['диня', 'дині', 'динею', 'динь', 'диню'], en: ['melon', 'cantaloupe', 'honeydew'], ids: ['F746770', 'S169911'], typ: [200, 'g'] },
  // Grapefruit, raw, pink and red, all areas
  { key: 'grapefruit', uk: ['грейпфрут', 'грейпфрута', 'грейпфрутом', 'грейпфрути'], en: ['grapefruit'], ids: ['S174673', 'S173034'], g: 123, typ: [0.5, 'pcs'] },
  // Mangos, raw
  { key: 'mango', uk: ['манго'], en: ['mango', 'mangos', 'mangoes'], ids: ['S169910'], g: 207, typ: [0.5, 'pcs'] },
  // Pomegranates, raw
  { key: 'pomegranate', uk: ['гранат', 'граната', 'гранатом', 'гранати'], en: ['pomegranate'], ids: ['S169134'] },
  // Figs, raw
  { key: 'fig', uk: ['інжир', 'інжиру', 'інжири'], en: ['fig', 'figs'], ids: ['S173021'], g: 50, typ: [2, 'pcs'] },
  // Dates, medjool
  { key: 'dates', uk: ['фініки', 'фініків', 'фінік', 'фініками'], en: ['dates', 'date', 'medjool'], ids: ['S168191'], g: 24, typ: [3, 'pcs'] },
  // Raisins, dark, seedless (Includes foods for USDA's Food Distribution P
  { key: 'raisins', uk: ['родзинки', 'родзинок', 'родзинками', 'ізюм', 'ізюму'], en: ['raisins', 'raisin'], ids: ['S168165'], typ: [30, 'g'] },
  // Plums, dried (prunes), uncooked
  { key: 'prunes', uk: ['чорнослив', 'чорносливу', 'чорносливом', 'курага', 'кураги', 'курагою', 'сухофрукти'], en: ['prunes', 'prune', 'dried apricots', 'dried fruit', 'dried plums'], ids: ['S168162', 'S173941'], typ: [30, 'g'] },
  // Cranberries, raw
  { key: 'cranberry', uk: ['журавлина', 'журавлини', 'журавлиною', 'брусниця', 'брусниці', 'порічки', 'смородина', 'смородини'], en: ['cranberry', 'cranberries', 'currant', 'currants', 'lingonberry'], ids: ['S171722', 'S173963'] },
  // Seeds, sunflower seed kernels, dry roasted, with salt added
  { key: 'watermelon-seeds', uk: ['насіння', 'насіння соняшника', 'соняшникове насіння', 'гарбузове насіння', 'насіння гарбуза'], en: ['sunflower seeds', 'pumpkin seeds', 'seeds'], ids: ['F325524', 'F2515380'], typ: [30, 'g'] },
  // Applesauce, canned, unsweetened, with added ascorbic acid
  { key: 'applesauce', uk: ['яблучне пюре', 'пюре яблучне', 'яблучний мус'], en: ['applesauce'], ids: ['S167772'] },
  // Nuts, almonds, whole, raw
  { key: 'almonds', uk: ['мигдаль', 'мигдалю', 'мигдалем'], en: ['almonds', 'almond'], ids: ['F2346393'], typ: [30, 'g'] },
  // Nuts, walnuts, English, halves, raw
  { key: 'walnuts', uk: ['волоський горіх', 'волоські горіхи', 'волоських горіхів', 'горіхи волоські', 'грецький горіх', 'грецькі горіхи'], en: ['walnuts', 'walnut'], ids: ['F2346394'], typ: [30, 'g'] },
  // Peanuts, all types, dry-roasted, without salt
  { key: 'peanuts', uk: ['арахіс', 'арахісу', 'арахісом'], en: ['peanuts', 'peanut'], ids: ['S173806', 'S172430'], typ: [30, 'g'] },
  // Nuts, cashew nuts, raw
  { key: 'cashew', uk: ['кешью', 'горіхи кешью'], en: ['cashews', 'cashew'], ids: ['F2515374', 'S170571'], typ: [30, 'g'] },
  // Nuts, hazelnuts or filberts, raw
  { key: 'nuts', uk: ['горіхи', 'горіхів', 'горіхами', 'горіх', 'фундук', 'фундука', 'фісташки', 'фісташок', 'мікс горіхів', 'суміш горіхів'], en: ['nuts', 'hazelnuts', 'hazelnut', 'pistachios', 'pistachio', 'mixed nuts'], ids: ['F2515375', 'F2515379', 'S170585'], typ: [30, 'g'] },
  // Seeds, chia seeds, dried
  { key: 'chia', uk: ['чіа', 'насіння чіа', 'льон', 'лляне насіння', 'насіння льону', 'кунжут', 'кунжуту'], en: ['chia', 'chia seeds', 'flax', 'flaxseed', 'sesame'], ids: ['S170554', 'S169414', 'S170150'], add: [10, 'g'] },
  // Oil, olive, salad or cooking
  { key: 'olive-oil', uk: ['оливкова олія', 'олія оливкова', 'оливкової олії', 'олія з оливок'], en: ['olive oil', 'extra virgin olive oil'], ids: ['S171413'], liquid: true, typ: [10, 'ml'], add: [10, 'ml'] },
  // Oil, sunflower, linoleic (less than 60%)
  { key: 'oil', uk: ['олія', 'олії', 'олією', 'олію', 'соняшникова олія', 'олія соняшникова', 'рослинна олія', 'рослинної олії', 'олія рослинна'], en: ['oil', 'vegetable oil', 'sunflower oil', 'cooking oil'], ids: ['S171017'], liquid: true, typ: [10, 'ml'], add: [10, 'ml'] },
  // Oil, coconut
  { key: 'coconut-oil', uk: ['кокосова олія', 'олія кокосова'], en: ['coconut oil'], ids: ['F330458'], liquid: true, typ: [10, 'ml'], add: [10, 'ml'] },
  // Margarine, regular, 80% fat, composite, stick, with salt, with added v
  { key: 'margarine', uk: ['маргарин', 'маргарину', 'маргарином'], en: ['margarine'], ids: ['S171435', 'S171437'], add: [10, 'g'] },
  // Salad dressing, mayonnaise, regular
  { key: 'mayonnaise', uk: ['майонез', 'майонезу', 'майонезом', 'майонезі'], en: ['mayonnaise', 'mayo'], ids: ['S171009'], add: [15, 'g'] },
  // Catsup
  { key: 'ketchup', uk: ['кетчуп', 'кетчупу', 'кетчупом'], en: ['ketchup', 'catsup'], ids: ['S168556'], add: [15, 'g'] },
  // Mustard, prepared, yellow
  { key: 'mustard', uk: ['гірчиця', 'гірчиці', 'гірчицею', 'гірчицю'], en: ['mustard'], ids: ['F326698'], add: [5, 'g'] },
  // Soy sauce made from soy and wheat (shoyu)
  { key: 'soy-sauce', uk: ['соєвий соус', 'соус соєвий', 'соєвого соусу'], en: ['soy sauce', 'shoyu'], ids: ['S174277'], add: [10, 'g'] },
  // Salt, table
  { key: 'salt', uk: ['сіль', 'солі', 'сіллю', 'сіль кухонна'], en: ['salt', 'table salt'], ids: ['S173468'], add: [1, 'g'] },
  // Vinegar, distilled
  { key: 'vinegar', uk: ['оцет', 'оцту', 'оцтом'], en: ['vinegar'], ids: ['S172237'], liquid: true, add: [10, 'ml'] },
  // Sauce, pasta, spaghetti/marinara, ready-to-serve
  { key: 'tomato-sauce', uk: ['томатний соус', 'соус томатний', 'томатна паста', 'томатної пасти', 'паста томатна', 'томат паста'], en: ['tomato sauce', 'tomato paste', 'pasta sauce'], ids: ['F332282', 'S170459'], add: [30, 'g'] },
  // Seeds, sesame butter, tahini, from roasted and toasted kernels (most c
  { key: 'tahini', uk: ['тахіні', 'тахіні паста', 'кунжутна паста'], en: ['tahini'], ids: ['S170189'], add: [15, 'g'] },
  // Beverages, coffee, brewed, prepared with tap water
  { key: 'coffee', uk: ['кава', 'кави', 'каву', 'кавою', 'кофе', 'американо', 'чорна кава', 'кава чорна', 'кава без цукру', 'кава заварена'], en: ['coffee', 'black coffee', 'americano', 'brewed coffee'], ids: ['S171890', 'S171891'], liquid: true, typ: [200, 'ml'] },
  // Beverages, coffee, brewed, espresso, restaurant-prepared
  { key: 'espresso', uk: ['еспресо', 'ристретто', 'подвійний еспресо'], en: ['espresso'], ids: ['S171891'], liquid: true, typ: [30, 'ml'] },
  // Beverages, coffee, instant, regular, powder
  { key: 'coffee-instant', uk: ['розчинна кава', 'кава розчинна', 'нескафе'], en: ['instant coffee', 'nescafe'], ids: ['S171893'], typ: [2, 'g'] },
  // Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin
  { key: 'latte', uk: ['лате', 'капучино', 'флет уайт', 'молочна кава'], en: ['latte', 'cappuccino', 'flat white'], ids: ['F746778'], liquid: true, typ: [250, 'ml'] },
  // Beverages, tea, black, brewed, prepared with tap water
  { key: 'tea', uk: ['чай', 'чаю', 'чаєм', 'чаї', 'чорний чай', 'чай чорний', 'чай заварений', 'чай без цукру', 'зелений чай', 'чай зелений', 'трав\'яний чай', 'чай трав\'яний'], en: ['tea', 'black tea', 'green tea', 'herbal tea', 'brewed tea'], ids: ['S173227', 'S171917'], liquid: true, typ: [200, 'ml'] },
  // Water, bottled, generic
  { key: 'water', uk: ['вода', 'води', 'водою', 'воду', 'мінеральна вода', 'вода мінеральна', 'газована вода', 'вода газована', 'питна вода'], en: ['water', 'mineral water', 'sparkling water', 'drinking water'], ids: ['S174158'], liquid: true, typ: [250, 'ml'] },
  // Orange juice, raw (Includes foods for USDA's Food Distribution Program
  { key: 'juice', uk: ['сік', 'соку', 'соком', 'соки', 'свіжовичавлений сік'], en: ['juice', 'fruit juice'], ids: ['S169098', 'S173933'], liquid: true, typ: [200, 'ml'] },
  // Apple juice, canned or bottled, unsweetened, without added ascorbic ac
  { key: 'apple-juice', uk: ['яблучний сік', 'сік яблучний', 'яблучного соку'], en: ['apple juice'], ids: ['S173933'], liquid: true, typ: [200, 'ml'] },
  // Orange juice, raw (Includes foods for USDA's Food Distribution Program
  { key: 'orange-juice', uk: ['апельсиновий сік', 'сік апельсиновий', 'апельсинового соку'], en: ['orange juice'], ids: ['S169098'], liquid: true, typ: [200, 'ml'] },
  // Beverages, carbonated, cola, regular
  { key: 'cola', uk: ['кола', 'колу', 'коли', 'колою', 'кока-кола', 'пепсі', 'лимонад', 'газований напій', 'газована'], en: ['cola', 'coke', 'pepsi', 'soda', 'soft drink', 'lemonade', 'fizzy drink'], ids: ['S174852'], liquid: true, typ: [330, 'ml'] },
  // Alcoholic beverage, beer, regular, all
  { key: 'beer', uk: ['пиво', 'пива', 'пивом', 'пиві', 'світле пиво', 'темне пиво'], en: ['beer', 'lager', 'ale'], ids: ['S168746'], liquid: true, typ: [500, 'ml'] },
  // Alcoholic Beverage, wine, table, red, Gamay
  { key: 'wine', uk: ['вино', 'вина', 'вином', 'вині', 'червоне вино', 'біле вино', 'вино червоне', 'вино біле'], en: ['wine', 'red wine', 'white wine'], ids: ['S171872', 'S173195'], liquid: true, typ: [150, 'ml'] },
  // Alcoholic beverage, distilled, all (gin, rum, vodka, whiskey) 86 proof
  { key: 'vodka', uk: ['горілка', 'горілки', 'горілкою', 'віскі', 'коньяк', 'коньяку', 'ром', 'джин', 'текіла'], en: ['vodka', 'whiskey', 'whisky', 'cognac', 'brandy', 'rum', 'gin', 'tequila'], ids: ['S171919'], liquid: true, typ: [50, 'ml'] },
  // Beverages, Energy drink, RED BULL
  { key: 'energy', uk: ['енергетик', 'енергетичний напій', 'ред бул'], en: ['energy drink', 'red bull', 'monster'], ids: ['S173210'], liquid: true, typ: [250, 'ml'] },
  // Beverages, fruit punch drink, without added nutrients, canned
  { key: 'kompot', uk: ['компот', 'компоту', 'компотом', 'узвар', 'кисіль', 'морс', 'морсу'], en: ['compote', 'kissel', 'fruit drink'], ids: ['S171914'], liquid: true, typ: [200, 'ml'] },
  // Beverages, Whey protein powder isolate
  { key: 'protein-powder', uk: ['протеїн', 'протеїну', 'сироватковий протеїн', 'протеїн порошок', 'вей', 'вей протеїн'], en: ['protein powder', 'whey', 'whey protein', 'protein'], ids: ['S173177'], typ: [30, 'g'] },
  // Beverages, carbonated, root beer
  { key: 'kvass', uk: ['квас', 'квасу', 'квасом'], en: ['kvass', 'root beer'], ids: ['S171871'], liquid: true, typ: [200, 'ml'] },
  // Pizza, cheese topping, regular crust, frozen, cooked
  { key: 'pizza', uk: ['піца', 'піци', 'піцу', 'піцею', 'шматок піци', 'піцца'], en: ['pizza', 'slice of pizza'], ids: ['S170317', 'S170373'], g: 107, typ: [1, 'pcs'] },
  // McDONALD'S, Hamburger
  { key: 'burger', uk: ['бургер', 'бургера', 'бургери', 'чізбургер', 'гамбургер'], en: ['burger', 'hamburger', 'cheeseburger'], ids: ['S170717', 'S170320'], typ: [1, 'pcs'] },
  // Soup, vegetable beef, canned, condensed
  { key: 'borscht', uk: ['борщ', 'борщу', 'борщем', 'борщі', 'суп', 'супу', 'супом', 'супи'], en: ['borscht', 'soup'], ids: ['S171163', 'S172909'], typ: [300, 'g'] },
  // Dumpling, potato- or cheese-filled, frozen
  { key: 'dumplings', uk: ['вареники', 'вареників', 'пельмені', 'пельменів', 'пельменями', 'варениками', 'равіолі', 'хінкалі'], en: ['dumplings', 'pelmeni', 'ravioli', 'vareniki'], ids: ['S169779'], typ: [150, 'g'] },
  // Fast foods, submarine sandwich, cold cut on white bread with lettuce a
  { key: 'sandwich', uk: ['бутерброд', 'бутерброди', 'бутерброду', 'сендвіч', 'сендвічі', 'сендвіча'], en: ['sandwich', 'sandwiches'], ids: ['S170696'], typ: [150, 'g'] },
  // Fast foods, burrito, with beans and beef
  { key: 'shawarma', uk: ['шаурма', 'шаверма', 'шаурму', 'кебаб', 'хот-дог', 'хот дог'], en: ['shawarma', 'kebab', 'doner', 'gyro', 'burrito'], ids: ['S173277'], typ: [1, 'pcs'] },
  // Beef, ground, 85% lean meat / 15% fat, patty, cooked, pan-broiled
  { key: 'cutlet', uk: ['котлета', 'котлети', 'котлет', 'котлетою', 'котлету', 'фрикадельки', 'тефтелі'], en: ['cutlet', 'cutlets', 'meatballs', 'meatball', 'patty'], ids: ['S174033'], g: 70, typ: [2, 'pcs'] },
  // Potato salad, home-prepared
  { key: 'salad-olivier', uk: ['олів\'є', 'олів’є', 'оливье', 'вінегрет', 'вінегрету'], en: ['olivier', 'vinaigrette salad', 'potato salad'], ids: ['S169269'], typ: [200, 'g'] },
  // Cake, cheesecake, commercially prepared
  { key: 'cheesecake', uk: ['чізкейк', 'чізкейку'], en: ['cheesecake'], ids: ['S172711'], typ: [100, 'g'] },
  // Snacks, popcorn, air-popped
  { key: 'popcorn', uk: ['попкорн', 'попкорну'], en: ['popcorn'], ids: ['S167959'], typ: [30, 'g'] },
  // Snacks, granola bars, soft, uncoated, plain
  { key: 'granola-bar', uk: ['батончик', 'батончики', 'злаковий батончик', 'протеїновий батончик', 'мюслі батончик'], en: ['granola bar', 'protein bar', 'bar', 'cereal bar'], ids: ['S167954'], typ: [1, 'pcs'] },
  // Cereals ready-to-eat, RALSTON Corn Flakes
  { key: 'cereal', uk: ['пластівці', 'пластівців', 'пластівцями', 'сухий сніданок', 'кукурудзяні пластівці', 'кукурудзяні палички', 'кукурудзяні'], en: ['cereal', 'cornflakes', 'corn flakes', 'breakfast cereal'], ids: ['S174648'], typ: [40, 'g'] },
];
