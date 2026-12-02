import { Injectable, Pipe, PipeTransform, inject, signal } from '@angular/core';
import { Lang } from './models';
import { DICT } from './i18n.dict';

@Injectable({ providedIn: 'root' })
export class I18n {
  readonly lang = signal<Lang>(I18n.initial());

  private static initial(): Lang {
    try {
      const saved = localStorage.getItem('lang');
      if (saved === 'en' || saved === 'uk') return saved;
    } catch {}
    return navigator.language.startsWith('uk') ? 'uk' : 'en';
  }

  setLang(lang: Lang) {
    this.lang.set(lang);
    document.documentElement.lang = lang;
    try {
      localStorage.setItem('lang', lang);
    } catch {}
  }

  t(key: string, params?: Record<string, string | number>): string {
    const entry = DICT[key];
    let text = entry ? entry[this.lang()] : key;
    if (params) for (const [k, v] of Object.entries(params)) text = text.replace(`{${k}}`, String(v));
    return text;
  }

  name(value: { en: string; uk: string } | string): string {
    return typeof value === 'string' ? value : value[this.lang()];
  }

  /** Unit symbols for micronutrients (g, mg, µg, ml). */
  unit(u: string): string {
    if (this.lang() === 'en') return u;
    return ({ g: 'г', mg: 'мг', 'µg': 'мкг', ml: 'мл' } as Record<string, string>)[u] ?? u;
  }

  locale(): string {
    return this.lang() === 'uk' ? 'uk-UA' : 'en-GB';
  }

  num(value: number, digits = 0): string {
    // no "-0" for tiny negatives (USDA carbs by difference can be -0.1)
    if (Math.abs(value) < 0.5 * 10 ** -digits) value = 0;
    return value.toLocaleString(this.locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  date(iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string {
    return new Date(iso + 'T12:00:00').toLocaleDateString(this.locale(), opts);
  }
}

@Pipe({ name: 't', pure: false })
export class TPipe implements PipeTransform {
  private i18n = inject(I18n);
  transform(key: string, params?: Record<string, string | number>): string {
    return this.i18n.t(key, params);
  }
}
