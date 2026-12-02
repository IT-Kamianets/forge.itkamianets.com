import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18n, TPipe } from '../../../core/i18n.service';
import { Favorite, Food } from '../../../core/models';
import { Icon } from '../../../shared/icon';
import { Sheet } from '../../../shared/sheet';
import { Amount } from '../amount-picker';
import { FoodCard } from './food-card';
import { LibSeg, PlateStore } from './plate-store';

type Sort = 'created' | 'name' | 'used';

interface Row {
  id: string;
  food: Food;
  fav?: Favorite;
  amount?: Amount;
}

/** Library: own recipes, own foods and favourites, with sort, filter (the bottom field), row menu and create buttons. */
@Component({
  selector: 'app-library-tab',
  imports: [TPipe, Icon, Sheet, FormsModule, FoodCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './library-tab.html',
  styleUrl: './plate-shared.scss',
})
export class LibraryTab {
  protected readonly store = inject(PlateStore);
  protected readonly i18n = inject(I18n);
  private readonly data = this.store.data;

  protected readonly sort = signal<Sort>('created');
  protected readonly menu = signal<Row | null>(null);
  protected readonly confirmDelete = signal(false);

  protected readonly segs: { id: LibSeg; label: string }[] = [
    { id: 'recipes', label: 'add.lib.recipes' },
    { id: 'foods', label: 'add.lib.foods' },
    { id: 'favorites', label: 'add.favorites' },
  ];
  protected readonly sorts: { id: Sort; label: string }[] = [
    { id: 'created', label: 'plate.sort.created' },
    { id: 'name', label: 'plate.sort.name' },
    { id: 'used', label: 'plate.sort.used' },
  ];

  protected readonly rows = computed<Row[]>(() => {
    const seg = this.store.libSeg();
    const q = this.store.query().trim().toLowerCase();
    let rows: Row[];
    if (seg === 'favorites') {
      rows = [];
      for (const fav of this.data.favorites()) {
        const food = this.data.food(fav.foodId);
        if (food) rows.push({ id: fav.id, fav, food, amount: { grams: fav.grams, unit: fav.unit } });
      }
    } else {
      const own = this.data.foodsDb.userFoods().filter((f) => (seg === 'recipes') === (f.source === 'recipe'));
      rows = own.map((food) => ({ id: food.id, food }));
    }
    if (q) rows = rows.filter((r) => this.title(r).toLowerCase().includes(q) || this.store.foodName(r.food).toLowerCase().includes(q));
    return this.sorted(rows);
  });

  protected readonly segLabel = computed(() => this.segs.find((s) => s.id === this.store.libSeg())!.label);

  protected title(r: Row): string {
    return r.fav?.nickname || this.store.foodName(r.food);
  }

  private sorted(rows: Row[]): Row[] {
    const usage = this.data.usage();
    const idx = new Map(rows.map((r, i) => [r.id, i]));
    switch (this.sort()) {
      case 'name':
        return [...rows].sort((a, b) => this.title(a).localeCompare(this.title(b), this.i18n.locale()));
      case 'used':
        return [...rows].sort((a, b) => (usage[b.food.id] ?? 0) - (usage[a.food.id] ?? 0) || idx.get(b.id)! - idx.get(a.id)!);
      default: {
        // favourites are stored newest first, own foods oldest first
        const newestFirst = this.store.libSeg() === 'favorites';
        return [...rows].sort(
          (a, b) =>
            (b.food.createdAt ?? '').localeCompare(a.food.createdAt ?? '') ||
            (newestFirst ? idx.get(a.id)! - idx.get(b.id)! : idx.get(b.id)! - idx.get(a.id)!),
        );
      }
    }
  }

  protected create() {
    this.store.go([this.store.libSeg() === 'recipes' ? '/recipe/new' : '/food/new']);
  }

  protected open(r: Row) {
    this.store.openFood(r.food, r.amount);
  }

  protected add(r: Row) {
    this.store.addToPlate(r.food, r.amount);
  }

  protected openMenu(r: Row) {
    this.confirmDelete.set(false);
    this.menu.set(r);
  }

  protected edit(r: Row) {
    this.menu.set(null);
    this.store.go(r.food.source === 'recipe' ? ['/recipe', r.food.id, 'edit'] : ['/food', r.food.id, 'edit']);
  }

  protected prepare(r: Row) {
    this.menu.set(null);
    this.store.go(['/recipe', r.food.id]);
  }

  protected toCustom(r: Row) {
    this.menu.set(null);
    this.store.go(['/food/new'], { copy: r.food.id });
  }

  protected remove(r: Row) {
    if (r.fav) this.data.removeFavorite(r.fav.id);
    else this.data.removeFood(r.food.id);
    this.menu.set(null);
  }
}
