import { ChangeDetectionStrategy, Component, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { FoodsService, foodEmoji } from '../../../core/foods.service';
import { I18n, TPipe } from '../../../core/i18n.service';
import { Favorite, Food } from '../../../core/models';
import { OffService } from '../../../core/off.service';
import { Icon } from '../../../shared/icon';
import { FoodCard } from './food-card';
import { PlateStore, foodsAroundHour } from './plate-store';

/** Search: favourites, hour picks and recent foods when empty; History / My / USDA / Open Food Facts groups for a query. */
@Component({
  selector: 'app-search-tab',
  imports: [TPipe, Icon, FoodCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './search-tab.html',
  styleUrl: './plate-shared.scss',
})
export class SearchTab implements OnDestroy {
  protected readonly store = inject(PlateStore);
  protected readonly i18n = inject(I18n);
  private readonly foods = inject(FoodsService);
  private readonly off = inject(OffService);
  private readonly data = this.store.data;

  protected readonly expanded = signal<Record<string, boolean>>({});
  protected readonly offState = signal<'idle' | 'loading' | 'done' | 'error'>('idle');
  protected readonly offHits = signal<Food[]>([]);
  private offTimer?: ReturnType<typeof setTimeout>;
  private offAbort?: AbortController;

  protected readonly q = computed(() => this.store.query().trim());
  protected readonly hh = computed(() => `${String(this.store.hour()).padStart(2, '0')}:00`);

  // ---------- empty query ----------
  protected readonly favs = computed(() =>
    this.data
      .favorites()
      .map((fav) => ({ fav, food: this.data.food(fav.foodId) }))
      .filter((x): x is { fav: Favorite; food: Food } => !!x.food),
  );
  protected readonly hourPicks = computed(() => foodsAroundHour(this.data, this.store.hour(), 8));
  protected readonly recent = computed(() => this.data.historyFoods().slice(0, 15));

  // ---------- with a query ----------
  private readonly hits = computed(() => (this.q() ? this.foods.search(this.q(), this.data.usage(), 200).map((h) => h.food) : []));
  private readonly historyIds = computed(() => new Set(this.data.historyFoods().map((f) => f.id)));
  protected readonly history = computed(() => this.hits().filter((f) => this.historyIds().has(f.id)).slice(0, 10));
  private readonly rest = computed(() => this.hits().filter((f) => !this.historyIds().has(f.id)));
  protected readonly mine = computed(() => this.rest().filter((f) => f.source !== 'usda'));
  protected readonly usda = computed(() => this.rest().filter((f) => f.source === 'usda'));
  protected readonly offOnly = computed(() => {
    const known = new Set(this.foods.userFoods().map((f) => f.id));
    return this.offHits().filter((f) => !known.has(f.id));
  });

  constructor() {
    // Open Food Facts after a pause in typing
    effect(() => {
      const q = this.q();
      clearTimeout(this.offTimer);
      this.offAbort?.abort();
      if (q.length < 3) {
        this.offState.set('idle');
        this.offHits.set([]);
        return;
      }
      this.offTimer = setTimeout(() => this.searchOff(q), 800);
    });
  }

  ngOnDestroy() {
    clearTimeout(this.offTimer);
    this.offAbort?.abort();
  }

  private async searchOff(q: string) {
    this.offAbort = new AbortController();
    this.offState.set('loading');
    try {
      this.offHits.set(await this.off.search(q, this.i18n.lang(), this.offAbort.signal));
      this.offState.set('done');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') this.offState.set('error');
    }
  }

  protected cap(list: Food[], key: string): Food[] {
    return this.expanded()[key] ? list : list.slice(0, 10);
  }

  protected more(key: string) {
    this.expanded.update((e) => ({ ...e, [key]: true }));
  }

  protected favEmoji(fav: Favorite, food: Food): string {
    return fav.emoji || foodEmoji(food);
  }

  protected favAmount(fav: Favorite, food: Food): string {
    return this.store.amountText(food, { grams: fav.grams, unit: fav.unit });
  }

  protected openFav(fav: Favorite, food: Food) {
    this.store.openFood(food, { grams: fav.grams, unit: fav.unit });
  }

  protected createOwn() {
    this.store.go(['/food/new'], this.q() ? { name: this.store.query().trim() } : undefined);
  }
}
