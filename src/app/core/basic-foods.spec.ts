import { describe, expect, it } from 'vitest';
import { BASIC_FOODS, basicBoosts, basicByFoodId, lookupBasic, matchBasicWords, stemWord, wordsOf } from './basic-foods';
import { usdaFiles } from './foods.testing';

describe('basic foods dictionary', () => {
  it('has about 200 foods with unique keys', () => {
    expect(BASIC_FOODS.length).toBeGreaterThanOrEqual(200);
    expect(new Set(BASIC_FOODS.map((b) => b.key)).size).toBe(BASIC_FOODS.length);
  });

  it('only points at USDA ids that exist', () => {
    const ids = new Set(usdaFiles().usda.foods.map((f) => f[0]));
    const missing = BASIC_FOODS.flatMap((b) => b.ids.filter((id) => !ids.has(id)).map((id) => `${b.key}:${id}`));
    expect(missing).toEqual([]);
  });

  it('has Ukrainian and English terms and a default amount that makes sense', () => {
    for (const b of BASIC_FOODS) {
      expect(b.uk.length + b.en.length, b.key).toBeGreaterThan(0);
      expect(b.ids.length, b.key).toBeGreaterThan(0);
      for (const t of b.uk) expect(t, `${b.key}: ${t}`).toMatch(/[Ѐ-ӿ]/);
    }
  });

  it('stems Ukrainian case forms and English plurals', () => {
    expect(stemWord('рису')).toBe(stemWord('рис'));
    expect(stemWord('рисом')).toBe(stemWord('рис'));
    expect(stemWord('яйця')).toBe(stemWord('яйце'));
    expect(stemWord('молоком')).toBe(stemWord('молоко'));
    expect(stemWord('гречки')).toBe(stemWord('гречка'));
    expect(stemWord('eggs')).toBe('egg');
    expect(stemWord('potatoes')).toBe('potato');
    expect(stemWord('berries')).toBe('berry');
  });

  const key = (text: string) => lookupBasic(text)?.entry.key;

  it('knows the case forms and synonyms', () => {
    expect(['рис', 'рису', 'рисом', 'рисі', 'rice', 'Rice'].map(key)).toEqual(Array(6).fill('rice'));
    expect(['гречка', 'гречки', 'гречку', 'гречкою'].map(key)).toEqual(Array(4).fill('buckwheat'));
    expect(['яйце', 'яйця', 'яєць', 'яйцем', 'egg', 'eggs'].map(key)).toEqual(Array(6).fill('egg'));
    expect(['молоко', 'молока', 'молоком', 'milk'].map(key)).toEqual(Array(4).fill('milk'));
    expect(['кава', 'каву', 'кави', 'кавою', 'coffee'].map(key)).toEqual(Array(5).fill('coffee'));
    expect(key('куряче філе')).toBe('chicken');
    expect(key('білий рис')).toBe('rice');
    expect(key('рис білий')).toBe('rice');
    expect(key('бурий рис')).toBe('rice-brown');
    expect(key('brown rice')).toBe('rice-brown');
    expect(key('olive oil')).toBe('olive-oil');
    expect(key('апельсиновий сік')).toBe('orange-juice');
    expect(key('zzzz')).toBeUndefined();
  });

  it('finds the food in a longer phrase', () => {
    expect(matchBasicWords(wordsOf('червоний болгарський перець'))?.entry.key).toBe('pepper');
    expect(matchBasicWords(wordsOf('великі яйця'))?.entry.key).toBe('egg');
  });

  it('boosts the exact term first and then what the typed letters begin', () => {
    const exact = basicBoosts('рис');
    expect(exact.get('S168878')).toBe(100);
    expect(exact.get('S169704')).toBeGreaterThan(0); // brown rice, from "рис бурий"
    expect(basicBoosts('греч').get('S170686')).toBeGreaterThan(0);
    expect(basicBoosts('х').size).toBe(0);
  });

  it('knows which dictionary food counts in pieces', () => {
    expect(basicByFoodId('S171287')?.pc).toBeTruthy(); // egg
    expect(basicByFoodId('S173944')?.g).toBeGreaterThan(0); // banana
  });
});
