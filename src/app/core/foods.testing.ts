// Test helper (not part of the app build): a FoodsService filled from the real USDA files on disk.
import { TestBed } from '@angular/core/testing';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FoodsService, UkFile, UsdaFile } from './foods.service';
import { I18n } from './i18n.service';

const read = <T>(file: string): T => JSON.parse(readFileSync(join(process.cwd(), 'public', 'data', file), 'utf8')) as T;

let files: { usda: UsdaFile; uk: UkFile } | null = null;
let shared: { foods: FoodsService; i18n: I18n } | null = null;

export function usdaFiles(): { usda: UsdaFile; uk: UkFile } {
  return (files ??= { usda: read<UsdaFile>('usda.json'), uk: read<UkFile>('usda_uk.json') });
}

/** One loaded FoodsService for the whole test file (loading the base takes a moment); the app language is set per call. */
export function foodsService(lang: 'en' | 'uk'): FoodsService {
  if (!shared) {
    const i18n = TestBed.inject(I18n);
    const foods = TestBed.inject(FoodsService);
    const { usda, uk } = usdaFiles();
    foods.loadFrom(usda, uk);
    shared = { foods, i18n };
  }
  shared.i18n.setLang(lang);
  return shared.foods;
}
