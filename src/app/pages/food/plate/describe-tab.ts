import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { parseDescription } from '../../../core/describe';
import { FoodsService } from '../../../core/foods.service';
import { I18n, TPipe } from '../../../core/i18n.service';
import { Icon } from '../../../shared/icon';
import { Sheet } from '../../../shared/sheet';
import { MacroLine } from './macro-line';
import { SwipeRow } from './swipe-row';
import { DescribeGroup, PlateItem, PlateStore, macrosOf } from './plate-store';

const MAX_CANDIDATES = 5;

/**
 * Describe a meal in words: "2 eggs and toast". The best match of every item goes straight onto the plate with the parsed
 * amount; each can be replaced by another match, adjusted (tap) or taken off. Local parser, no network.
 */
@Component({
  selector: 'app-describe-tab',
  imports: [TPipe, FormsModule, Icon, Sheet, MacroLine, SwipeRow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './describe-tab.html',
  styleUrl: './plate-shared.scss',
})
export class DescribeTab {
  protected readonly store = inject(PlateStore);
  protected readonly i18n = inject(I18n);
  private readonly foods = inject(FoodsService);

  /** Rows of the result: the group and the plate item its best match went on (undefined: taken off the plate or no match). */
  protected readonly rows = computed(() => {
    const plate = this.store.plate();
    return (this.store.descGroups() ?? []).map((g) => ({ g, it: g.plateKey ? plate.find((p) => p.key === g.plateKey) : undefined }));
  });
  protected readonly plateKcal = computed(() => this.store.plateTotals().kcal);

  protected find() {
    const text = this.store.descText().trim();
    const fail = (key: string) => {
      this.store.descError.set(this.i18n.t(key));
      this.store.descGroups.set(null);
    };
    if (!text) return fail('plate.desc.empty');
    const items = parseDescription(text, this.i18n.lang());
    if (!items.length) return fail('plate.desc.none');
    const found = items.map((item) => ({ item, cands: this.foods.describeCandidates(item, this.store.data.usage(), MAX_CANDIDATES) }));
    if (found.every((g) => !g.cands.length)) return fail('plate.desc.noMatch');
    // the previous result leaves the plate, the new one takes its place
    const old = new Set((this.store.descGroups() ?? []).map((g) => g.plateKey).filter((k): k is string => !!k));
    if (old.size) this.store.plate.update((p) => p.filter((x) => !old.has(x.key)));
    this.store.descError.set('');
    this.store.descGroups.set(
      found.map((g) => ({ ...g, plateKey: g.cands.length ? this.store.placeOnPlate(g.cands[0].food, g.cands[0].amount) : null })),
    );
  }

  protected unitName(unit: string): string {
    return this.i18n.t('plate.u.' + unit);
  }

  protected name(it: PlateItem): string {
    return it.food ? this.store.foodName(it.food) : '';
  }

  protected macros(it: PlateItem) {
    return macrosOf(it.food!, it.amount.grams);
  }

  protected macrosOfCand(c: DescribeGroup['cands'][number]) {
    return macrosOf(c.food, c.amount.grams);
  }

  protected open(it: PlateItem) {
    this.store.openPlateItem(it);
  }

  /** × : the item leaves the plate and the result. */
  protected remove(g: DescribeGroup) {
    if (g.plateKey) this.store.removeItem(g.plateKey);
    this.store.descGroups.update((list) => (list ?? []).filter((x) => x !== g));
  }

  /** The best match was taken off the plate (in the plate view): put it back. */
  protected putBack(g: DescribeGroup) {
    const c = g.cands[0];
    if (!c) return;
    const key = this.store.placeOnPlate(c.food, c.amount);
    this.store.descGroups.update((list) => (list ?? []).map((x) => (x === g ? { ...x, plateKey: key } : x)));
  }

  protected pick(g: DescribeGroup, c: DescribeGroup['cands'][number]) {
    if (g.plateKey && this.store.plate().some((p) => p.key === g.plateKey)) this.store.replaceItem(g.plateKey, c.food, c.amount);
    else {
      const key = this.store.placeOnPlate(c.food, c.amount);
      this.store.descGroups.update((list) => (list ?? []).map((x) => (x === g ? { ...x, plateKey: key } : x)));
    }
    this.store.replaceSheet.set(null);
  }
}
