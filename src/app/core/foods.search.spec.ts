import { describe, expect, it } from 'vitest';
import { foodsService } from './foods.testing';
import { Food } from './models';

/** Ids of the top hits for a query, in the given app language. */
const top = (query: string, lang: 'en' | 'uk', n = 1, usage: Record<string, number> = {}) =>
  foodsService(lang)
    .search(query, usage, n)
    .map((h) => h.food);
const names = (foods: Food[]) => foods.map((f) => f.name.en);

describe('search: Ukrainian queries put the everyday food first', () => {
  const cases: [string, RegExp][] = [
    ['рис', /^Rice, white, long-grain, regular, enriched, cooked$/],
    ['рису', /^Rice, white, long-grain, regular, enriched, cooked$/],
    ['гречка', /^Buckwheat groats, roasted, cooked$/],
    ['гречку', /^Buckwheat groats, roasted, cooked$/],
    ['яйце', /^Egg, whole, raw, fresh$/],
    ['яйця', /^Egg, whole, raw, fresh$/],
    ['молоко', /^Milk, whole/],
    ['молока', /^Milk, whole/],
    ['кава', /^Beverages, coffee, brewed, prepared with tap water$/],
    ['каву', /^Beverages, coffee, brewed, prepared with tap water$/],
    ['чай', /^Beverages, tea, black, brewed/],
    ['вівсянка', /^Cereals, oats, regular and quick, unenriched, cooked/],
    ['макарони', /^Pasta, cooked/],
    ['курка', /^Chicken, broilers or fryers, breast, meat only, cooked/],
    ['хліб', /^Bread, (white )?wheat$/],
    ['банан', /^Bananas, raw$/],
    ['картопля', /^Potatoes, boiled/],
    ['помідор', /^Tomatoes, red, ripe, raw/],
    ['масло', /^Butter, salted$/],
    ['сир', /^Cheese, cheddar$/],
    ['сир кисломолочний', /^Cheese, cottage/],
    ['лосось', /^Fish, salmon, Atlantic/],
  ];
  for (const [q, expected] of cases) {
    it(`"${q}"`, () => {
      expect(top(q, 'uk')[0].name.en).toMatch(expected);
    });
  }

  it('rice: cooked white, then the other rice variants, never a mix or noodles first', () => {
    const list = names(top('рис', 'uk', 6));
    expect(list[0]).toMatch(/white.*cooked/);
    expect(list.slice(0, 4).every((n) => /^Rice,/.test(n))).toBe(true);
    expect(list.some((n) => /brown/.test(n))).toBe(true);
  });

  it('typing the beginning of a word finds the dictionary food', () => {
    expect(top('греч', 'uk')[0].name.en).toMatch(/^Buckwheat/);
    expect(top('вівс', 'uk', 3).some((f) => /oat/i.test(f.name.en))).toBe(true);
  });

  it('a complete word does not pull in longer words: "кава" is not "кавун"', () => {
    expect(names(top('кава', 'uk', 3)).some((n) => /Watermelon/.test(n))).toBe(false);
  });

  it('state words: "рис варений" is cooked, "рис сирий" is raw', () => {
    expect(top('рис варений', 'uk')[0].name.en).toMatch(/cooked/);
    expect(top('рис сирий', 'uk')[0].name.en).toMatch(/raw/);
  });
});

describe('search: English queries', () => {
  const cases: [string, RegExp][] = [
    ['egg', /^Egg, whole, raw, fresh$/],
    ['eggs', /^Egg, whole, raw, fresh$/],
    ['rice', /^Rice, white, long-grain, regular, enriched, cooked$/],
    ['milk', /^Milk, whole/],
    ['coffee', /^Beverages, coffee, brewed, prepared with tap water$/],
    ['tea', /^Beverages, tea, black, brewed/],
    ['oatmeal', /^Cereals, oats/],
    ['pasta', /^Pasta, cooked/],
    ['chicken breast', /^Chicken, broilers or fryers, breast, meat only, cooked/],
    ['bread', /^Bread, (white )?wheat$/],
    ['banana', /^Bananas, raw$/],
    ['apple', /^Apples, raw, with skin/],
    ['potato', /^Potatoes, boiled/],
    ['butter', /^Butter, salted$/],
    ['olive oil', /^Oil, olive/],
    ['brown rice', /^Rice, brown.*cooked/],
    ['greek yogurt', /^Yogurt, Greek, plain/],
  ];
  for (const [q, expected] of cases) {
    it(`"${q}"`, () => {
      expect(top(q, 'en')[0].name.en).toMatch(expected);
    });
  }

  it('"egg" is an egg, not eggnog or eggplant', () => {
    const list = names(top('egg', 'en', 4));
    expect(list.every((n) => /^Egg,/.test(n))).toBe(true);
  });
});

describe('search: ranking rules', () => {
  it('the user\'s own food and their usage beat the dictionary', () => {
    const f = foodsService('uk');
    const own: Food = { id: 'mine-1', name: { en: 'Rice', uk: 'Рис' }, source: 'mine', n: { kcal: 120 }, portions: [] };
    f.upsertUserFood(own);
    try {
      expect(f.search('рис', {}, 1)[0].food.id).toBe('mine-1');
    } finally {
      f.removeUserFood('mine-1');
    }
    // a lot of logging brown rice moves it up
    expect(f.search('рис', { S169704: 6 }, 1)[0].food.id).toBe('S169704');
  });

  it('baby food and restaurant records do not lead a plain query', () => {
    for (const q of ['яблуко', 'apple', 'oatmeal', 'банан']) {
      const first = top(q, q.match(/[а-я]/) ? 'uk' : 'en')[0];
      expect(first.name.en).not.toMatch(/^(Babyfood|Restaurant|School Lunch)/);
    }
  });

  it('drinks of the dictionary are in ml', () => {
    expect(top('молоко', 'uk')[0].liquid).toBe(true);
    expect(top('кава', 'uk')[0].liquid).toBe(true);
    expect(top('рис', 'uk')[0].liquid).toBeUndefined();
  });

  it('an unknown query gives nothing, a name search still works', () => {
    expect(top('zzzzqqq', 'en', 5)).toEqual([]);
    expect(top('Hummus', 'en')[0].name.en).toMatch(/Hummus/);
  });

  it('is fast enough to run on every keystroke', () => {
    const f = foodsService('uk');
    const t = performance.now();
    for (let i = 0; i < 10; i++) f.search('курка грудка', {}, 60);
    expect((performance.now() - t) / 10).toBeLessThan(80);
  });
});
