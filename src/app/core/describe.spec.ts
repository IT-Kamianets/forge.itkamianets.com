import { describe, expect, it } from 'vitest';
import { amountForParsed, parseDescription, portionFor } from './describe';
import { foodsService } from './foods.testing';
import { draftEmoji, foodEmoji } from './foods.service';
import { Food } from './models';

/** [token, qty, unit, predicted] of every parsed item. */
const brief = (text: string, lang: 'en' | 'uk') => parseDescription(text, lang).map((i) => [i.token, i.qty, i.unit, i.predicted]);

describe('parseDescription', () => {
  it('"2 яйця і 150 г рису, банан": three items, labels in the base form', () => {
    expect(brief('2 яйця і 150 г рису, банан', 'uk')).toEqual([
      ['Яйце', 2, 'pcs', false],
      ['Рис', 150, 'g', false],
      ['Банан', 1, 'pcs', true],
    ]);
  });

  it('group labels are nominative: "рис", not "Рису"', () => {
    const labels = (t: string) => parseDescription(t, 'uk').map((i) => i.token);
    expect(labels('150 г рису')).toEqual(['Рис']);
    expect(labels('200 г гречки')).toEqual(['Гречка']);
    expect(labels('рис з гречкою')).toEqual(['Рис', 'Гречка']);
    expect(labels('кава з молоком')).toEqual(['Кава', 'Молоко']);
    expect(labels('200 г сиру і 2 яйця')).toEqual(['Сир', 'Яйце']);
  });

  it('"кава з молоком": coffee in ml, a little milk as an add-on', () => {
    const items = parseDescription('кава з молоком', 'uk');
    expect(items.map((i) => [i.name, i.qty, i.unit, i.predicted, !!i.addon])).toEqual([
      ['кава', 200, 'ml', true, false],
      ['молоко', 30, 'ml', true, true],
    ]);
  });

  it('"two eggs and a slice of bread"', () => {
    expect(brief('two eggs and a slice of bread', 'en')).toEqual([
      ['Egg', 2, 'pcs', false],
      ['Bread', 1, 'slice', false],
    ]);
  });

  it('English: units, "a cup of", with, glued units', () => {
    expect(brief('150g chicken breast with rice 200 g', 'en')).toEqual([
      ['Chicken breast', 150, 'g', false],
      ['Rice', 200, 'g', false],
    ]);
    expect(brief('a cup of coffee and 2 slices of toast', 'en')).toEqual([
      ['Coffee', 1, 'cup', false],
      ['Bread', 2, 'slice', false],
    ]);
    expect(brief('banana', 'en')).toEqual([['Banana', 1, 'pcs', true]]);
  });

  it('Ukrainian: number words, decimals, units before the food', () => {
    expect(brief('два яйця, пів банана', 'uk')).toEqual([
      ['Яйце', 2, 'pcs', false],
      ['Банан', 0.5, 'pcs', false],
    ]);
    expect(brief('0,5 л молока', 'uk')).toEqual([['Молоко', 0.5, 'l', false]]);
    expect(brief('200 г гречки, 2 скибки хліба', 'uk')).toEqual([
      ['Гречка', 200, 'g', false],
      ['Хліб', 2, 'slice', false],
    ]);
    expect(brief('склянка соку', 'uk')).toEqual([['Сік', 1, 'cup', false]]);
  });

  it('a lone number after a drink is ml, after a food grams', () => {
    expect(brief('кава 250', 'uk')).toEqual([['Кава', 250, 'ml', false]]);
    expect(brief('курка 200', 'uk')).toEqual([['Курка', 200, 'g', false]]);
  });

  it('raw / dry wording picks the raw variant', () => {
    const [item] = parseDescription('сирий рис 50 г', 'uk');
    expect(item.basic).toBe('rice-raw');
  });

  it('unknown foods keep the typed words', () => {
    const [item] = parseDescription('50 g quinoa-like thing', 'en');
    expect(item.token).toBe('Quinoa-like thing');
    expect(item.basic).toBeUndefined();
  });

  it('empty text gives nothing', () => {
    expect(parseDescription('   ', 'uk')).toEqual([]);
  });
});

describe('Describe → foods', () => {
  const foods = () => foodsService('uk');

  it('puts the right food first for everyday phrases', () => {
    const f = foods();
    const first = (text: string, lang: 'en' | 'uk' = 'uk') =>
      parseDescription(text, lang).map((item) => f.describeCandidates(item, {}, 3)[0]?.food.name.en ?? '');
    expect(first('2 яйця і 150 г рису, банан')).toEqual([
      'Egg, whole, raw, fresh',
      expect.stringMatching(/^Rice, white, long-grain.*cooked/),
      'Bananas, raw',
    ]);
    expect(first('кава з молоком')).toEqual([expect.stringMatching(/^Beverages, coffee, brewed/), expect.stringMatching(/^Milk, whole/)]);
    expect(first('two eggs and a slice of bread', 'en')).toEqual(['Egg, whole, raw, fresh', expect.stringMatching(/^Bread, (white )?wheat/)]);
    expect(first('200 г гречки')).toEqual(['Buckwheat groats, roasted, cooked']);
    expect(first('150 г макаронів')).toEqual([expect.stringMatching(/^Pasta, cooked/)]);
    expect(first('курка 200 г')).toEqual([expect.stringMatching(/^Chicken, broilers or fryers, breast, meat only, cooked/)]);
  });

  it('counts pieces with the food\'s own portion: 2 eggs = 100 g, a banana = 118 g', () => {
    const f = foods();
    const eggs = f.describeCandidates(parseDescription('2 яйця', 'uk')[0], {}, 1)[0];
    expect(eggs.amount.grams).toBe(100);
    expect(eggs.amount.unit?.amount).toBe(2);
    const banana = f.describeCandidates(parseDescription('банан', 'uk')[0], {}, 1)[0];
    expect(Math.round(banana.amount.grams)).toBe(118);
  });

  it('drinks: 0.5 l of milk is 500 ml, a cup of coffee uses the cup portion', () => {
    const f = foods();
    const milk = f.describeCandidates(parseDescription('0,5 л молока', 'uk')[0], {}, 1)[0];
    expect(milk.food.liquid).toBe(true);
    expect(milk.amount.grams).toBe(500);
    const coffee = f.describeCandidates(parseDescription('чашка кави', 'uk')[0], {}, 1)[0];
    expect(coffee.food.liquid).toBe(true);
    expect(Math.round(coffee.amount.grams)).toBe(237);
  });

  it('never picks a cup or a slice as "one piece"', () => {
    const f = foods();
    const egg = f.food('S171287')!;
    expect(portionFor(egg, 'pcs')?.label.en).toBe('large');
    const apple = f.food('S171688')!;
    expect(portionFor(apple, 'pcs')?.label.en).toMatch(/medium/);
    expect(amountForParsed(apple, 1, 'pcs').grams).toBe(182);
  });
});

describe('Describe → own foods and recipes', () => {
  const own = (id: string, source: Food['source'], uk: string, en: string): Food => ({
    id,
    name: { uk, en },
    source,
    n: { kcal: 80, protein: 5, fat: 3, carbs: 8 },
    portions: [],
  });
  const first = (text: string, usage: Record<string, number> = {}) => {
    const f = foodsService('uk');
    return parseDescription(text, 'uk').map((item) => f.describeCandidates(item, usage, 3)[0]?.food);
  };
  const withOwn = (foods: Food[], run: () => void) => {
    const f = foodsService('uk');
    f.userFoods.set(foods);
    try {
      run();
    } finally {
      f.userFoods.set([]);
    }
  };

  it('"тарілка борщу" is a bowl and finds the dictionary soup when there is no own borscht', () => {
    const [item] = parseDescription('тарілка борщу', 'uk');
    expect([item.qty, item.unit]).toEqual([1, 'bowl']);
    expect(first('тарілка борщу')[0]?.source).toBe('usda');
  });

  it('an own recipe named like the words wins over the dictionary: "тарілка борщу" → "Борщ український з яловичиною"', () => {
    withOwn([own('recipe-b', 'recipe', 'Борщ український з яловичиною', 'Ukrainian borscht with beef')], () => {
      expect(first('тарілка борщу')[0]?.id).toBe('recipe-b');
      expect(first('борщ')[0]?.id).toBe('recipe-b');
      expect(first('борщ український')[0]?.id).toBe('recipe-b');
      expect(first('150 г борщу')[0]?.id).toBe('recipe-b');
    });
  });

  it('the closest own name leads: fewer extra words first, then the more used one', () => {
    const a = own('mine-a', 'mine', 'Борщ', 'Borscht');
    const b = own('recipe-b', 'recipe', 'Борщ український з яловичиною', 'Ukrainian borscht with beef');
    const c = own('recipe-c', 'recipe', 'Борщ швидкий', 'Quick borscht');
    withOwn([b, c, a], () => {
      expect(first('борщ')[0]?.id).toBe('mine-a');
    });
    withOwn([b, c], () => {
      expect(first('борщ', { 'recipe-c': 3 })[0]?.id).toBe('recipe-c');
    });
  });

  it('a far-away own name does not take over: "яйце" stays the egg, "суп" does not become borscht', () => {
    withOwn([own('mine-e', 'mine', 'Яйце по-селянськи з цибулею', 'Peasant eggs'), own('recipe-b', 'recipe', 'Борщ український', 'Ukrainian borscht')], () => {
      expect(first('яйце')[0]?.source).toBe('usda');
      expect(first('суп')[0]?.id).not.toBe('recipe-b');
    });
  });
});

describe('Emoji of a food while it is typed', () => {
  it('is the one it shows once saved (names in both languages, recipes 🍳)', () => {
    const name = { en: 'Dumplings with potato, mushrooms', uk: 'Вареники з картоплею, грибами' };
    expect(draftEmoji(name)).toBe(foodEmoji({ name, source: 'mine' } as Food));
    expect(draftEmoji({ en: 'Борщ', uk: 'Борщ' }, 'recipe')).toBe('🍳');
    // "грибами" is not fish ("риба")
    expect(draftEmoji({ en: 'Вареники з грибами', uk: 'Вареники з грибами' })).toBe('🍄');
  });
});
