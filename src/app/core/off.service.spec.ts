import { describe, expect, it } from 'vitest';
import { OffProduct, cleanServing, nameTier, rankOff } from './off.service';

const product = (code: string, extra: Partial<OffProduct>): OffProduct => ({
  code,
  nutriments: { 'energy-kcal_100g': 100 },
  ...extra,
});

describe('Open Food Facts clean-up', () => {
  it('normalises serving labels: "1 × 80.0g" → "80 г"', () => {
    expect(cleanServing('1 × 80.0g', 80)).toEqual({ en: '80 g', uk: '80 г' });
    expect(cleanServing('1 x 80g', 80)).toEqual({ en: '80 g', uk: '80 г' });
    expect(cleanServing('2 × 30.5g', 61)).toEqual({ en: '2 × 30.5 g', uk: '2 × 30.5 г' });
    expect(cleanServing('250.0 ml', 250)).toEqual({ en: '250 ml', uk: '250 мл' });
    expect(cleanServing('150 г', 150)).toEqual({ en: '150 g', uk: '150 г' });
    expect(cleanServing('1 cup (240.0 g)', 240)).toEqual({ en: '1 cup (240 g)', uk: '1 cup (240 г)' });
  });

  it('falls back to the grams when there is no label', () => {
    expect(cleanServing(undefined, 33)).toEqual({ en: '33 g', uk: '33 г' });
  });

  it('ranks Ukrainian and English names first, Russian-only names last', () => {
    expect(nameTier({ product_name_uk: 'Молоко' })).toBe(0);
    expect(nameTier({ product_name_en: 'Milk' })).toBe(0);
    expect(nameTier({ product_name: 'Пропаренный рис' })).toBe(2);
    expect(nameTier({ product_name: 'Рис відбірний' })).toBe(0);
    expect(nameTier({ product_name: 'Riz long' })).toBe(1);
    expect(nameTier({ product_name: 'Молоко' })).toBe(1);
  });

  it('puts products without a usable name to the bottom and strips language tags', () => {
    const foods = rankOff([
      product('1', { product_name: 'Пропаренный рис' }),
      product('2', { product_name: 'xx:ярмарка', product_name_uk: 'xx:Рис ярмарка' }),
      product('3', { product_name: 'Rice', product_name_en: 'Rice' }),
      product('4', { product_name: '' }),
    ]);
    expect(foods.map((f) => f.id)).toEqual(['off-2', 'off-3', 'off-1']);
    expect(foods[0].name.uk).toBe('Рис ярмарка');
  });

  it('strips the language tag from brands too', () => {
    const [a, b] = rankOff([product('7', { product_name_en: 'Milk', brands: 'xx:самокат, Other' }), product('8', { product_name_en: 'Tea', brands: ['en: Lipton'] })]);
    expect(a.brand).toBe('самокат');
    expect(b.brand).toBe('Lipton');
  });

  it('keeps the serving label clean on the food', () => {
    const [food] = rankOff([product('9', { product_name_en: 'Bar', serving_quantity: 80, serving_size: '1 × 80.0g' })]);
    expect(food.portions[0].label).toEqual({ en: '80 g', uk: '80 г' });
    expect(food.portions[0].g).toBe(80);
  });
});
