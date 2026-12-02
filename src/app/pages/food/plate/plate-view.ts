import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { I18n, TPipe } from '../../../core/i18n.service';
import { MICROS } from '../../../core/micros';
import { Bar } from '../../../shared/bar';
import { Icon } from '../../../shared/icon';
import { AmountPad } from '../amount-picker';
import { NutrientBreakdown } from './nutrient-breakdown';
import { MacroLine } from './macro-line';
import { MACRO_KEYS, PlateItem, PlateStore, itemMacros, nutrientTotals } from './plate-store';
import { SwipeRow } from './swipe-row';

/** The plate: items (tap = configurator, amount box = numpad, × or swipe left = remove), plate / day totals, all nutrients, log. */
@Component({
  selector: 'app-plate-view',
  imports: [TPipe, Icon, Bar, AmountPad, NutrientBreakdown, SwipeRow, MacroLine],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './plate-view.html',
  styleUrl: './plate-view.scss',
})
export class PlateView {
  protected readonly store = inject(PlateStore);
  protected readonly i18n = inject(I18n);

  protected readonly keys = MACRO_KEYS;
  protected readonly scope = signal<'plate' | 'day'>('plate');
  protected readonly allNutrients = signal(false);
  protected readonly editKey = this.store.plateEditKey;

  protected readonly editing = computed(() => this.store.plate().find((p) => p.key === this.editKey()));

  protected readonly totals = computed(() => {
    const plate = this.store.plateTotals();
    const eaten = this.store.dayEaten();
    return Object.fromEntries(this.keys.map((k) => [k, this.scope() === 'plate' ? plate[k] : plate[k] + eaten[k]])) as Record<(typeof MACRO_KEYS)[number], number>;
  });

  protected readonly values = computed(() => {
    const out = nutrientTotals(this.store.plate().map((p) => ({ food: p.food, quick: p.quick, grams: p.amount.grams })));
    if (this.scope() === 'plate') return out;
    const day = this.store.data;
    const eaten = day.dayTotals(this.store.date());
    for (const k of [...MACRO_KEYS, ...MICROS.map((m) => m.key)]) {
      const v = (MACRO_KEYS as string[]).includes(k) ? eaten[k as keyof typeof eaten] : day.dayNutrient(this.store.date(), k);
      if (v > 0 || out[k] != null) out[k] = (out[k] ?? 0) + v;
    }
    return out;
  });

  protected name(p: PlateItem): string {
    return p.food ? this.store.foodName(p.food) : p.quick!.name;
  }

  protected emoji(p: PlateItem): string {
    return p.food ? this.store.emoji(p.food) : '⚡';
  }

  protected macros(p: PlateItem) {
    return itemMacros(p);
  }

  protected parts(p: PlateItem): { n: string; u: string } {
    return p.food ? this.store.amountParts(p.food, p.amount) : { n: '1', u: this.i18n.t('plate.u.serving') };
  }

  protected open(p: PlateItem) {
    this.store.openPlateItem(p);
  }

  protected edit(p: PlateItem, ev: Event) {
    ev.stopPropagation();
    if (p.food) this.editKey.set(p.key);
  }

  protected remove(key: string) {
    this.store.removeItem(key);
    if (this.editKey() === key) this.editKey.set(null);
  }
}
