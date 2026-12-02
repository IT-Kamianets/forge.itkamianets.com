import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { I18n, TPipe } from '../../../core/i18n.service';
import { Icon } from '../../../shared/icon';
import { AmountPad } from '../amount-picker';
import { NutrientBreakdown } from './nutrient-breakdown';
import { MACRO_KEYS, MacroKey, PlateStore, nutrientTotals } from './plate-store';

/**
 * The food being added or edited: kcal and Б/Ж/В with the share of the daily targets and the day's bars, actions,
 * the full nutrient list collapsed under "All nutrients" and the numpad at the bottom.
 */
@Component({
  selector: 'app-configurator',
  imports: [TPipe, Icon, AmountPad, NutrientBreakdown],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './configurator.html',
  styleUrl: './configurator.scss',
})
export class Configurator {
  protected readonly store = inject(PlateStore);
  protected readonly i18n = inject(I18n);

  protected readonly keys = MACRO_KEYS;
  protected readonly padOpen = this.store.padOpen;

  constructor() {
    this.padOpen.set(true);
    inject(DestroyRef).onDestroy(() => this.padOpen.set(false));
  }

  protected readonly d = computed(() => this.store.draft()!);
  protected readonly m = this.store.draftMacros;
  protected readonly isRecipe = computed(() => !!this.d().food.recipe);
  protected readonly liked = computed(() => this.store.data.isFavorite(this.d().food.id));
  protected readonly values = computed(() => nutrientTotals([{ food: this.d().food, grams: this.d().amount.grams }]));
  protected readonly canCopy = computed(() => ['usda', 'off'].includes(this.d().food.source));

  protected readonly showAll = signal(false);

  /** One column per macro: this food's amount, its share of the daily target, and the day's bar (eaten, plate, this food). */
  protected readonly cols = computed(() =>
    this.keys.map((k) => {
      const eaten = this.store.dayEaten()[k];
      const plate = this.store.otherPlate()[k];
      const draft = this.m()[k];
      const target = this.store.targets()[k];
      const scale = Math.max(target, eaten + plate + draft, 1);
      return {
        k,
        value: draft,
        share: (draft / Math.max(1, target)) * 100,
        eaten: (eaten / scale) * 100,
        plate: (plate / scale) * 100,
        draft: (draft / scale) * 100,
      };
    }),
  );

  protected back() {
    if (this.d().mode === 'entry') this.store.requestClose();
    else this.store.draft.set(null);
  }

  protected removeFromPlate() {
    const key = this.d().key;
    if (key) this.store.removeItem(key);
    this.store.draft.set(null);
  }

  protected openFavorite() {
    this.store.favSheet.set({ food: this.d().food, amount: this.d().amount });
  }

  protected toCustom() {
    this.store.go(['/food/new'], { copy: this.d().food.id });
  }

  protected prepare() {
    this.store.go(['/recipe', this.d().food.id]);
  }
}
