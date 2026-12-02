import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DataService } from '../../core/data.service';
import { foodEmoji } from '../../core/foods.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Food, Portion, Text } from '../../core/models';
import { Icon } from '../../shared/icon';
import { Sheet } from '../../shared/sheet';
import { numText, parseNum } from './util';

export interface IngredientPick {
  food: Food;
  grams: number;
  unit?: { amount: number; label: Text };
}

const GRAM: Portion = { g: 1, amount: 1, label: { en: 'g', uk: 'г' } };

/**
 * Ingredient picker: search (own foods first, then the base), then the amount in grams or a portion.
 * With `food` set it opens straight on the amount step (changing an existing ingredient).
 */
@Component({
  selector: 'app-ingredient-sheet',
  imports: [Sheet, Icon, TPipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-sheet [title]="title()" [tall]="true" (closed)="closed.emit()">
      @if (!sel()) {
        <div class="search-box">
          <app-icon name="search" [size]="17" />
          <input [placeholder]="'recipe.ing.search' | t" [ngModel]="query()" (ngModelChange)="query.set($event)" autofocus />
        </div>
        @for (g of groups(); track g.key) {
          @if (g.items.length) {
            <div class="label gh">{{ g.key | t }}</div>
            <div class="card list">
              @for (f of g.items; track f.id) {
                <button type="button" class="hit" (click)="select(f)">
                  <span class="tile">{{ emoji(f) }}</span>
                  <span class="nm">
                    {{ i18n.name(f.name) }}
                    @if (f.brand) {
                      <span class="muted small"> · {{ f.brand }}</span>
                    }
                  </span>
                  <span class="muted small num">{{ i18n.num(f.n['kcal'] ?? 0) }} {{ 'unit.kcal' | t }}</span>
                </button>
              }
            </div>
          }
        } @empty {
          <p class="muted">{{ 'recipe.ing.none' | t }}</p>
        }
      } @else {
        <div class="head">
          <span class="tile big">{{ emoji(sel()!) }}</span>
          <div class="grow">
            <b>{{ i18n.name(sel()!.name) }}</b>
            <div class="muted small num">{{ i18n.num(sel()!.n['kcal'] ?? 0) }} {{ 'unit.kcal' | t }} · {{ per100 | t }}</div>
          </div>
          @if (!food()) {
            <button type="button" class="link" (click)="sel.set(null)">{{ 'recipe.ing.change' | t }}</button>
          }
        </div>
        <div class="qty-row">
          <input class="qty num" type="text" inputmode="decimal" [ngModel]="qtyText()" (ngModelChange)="qtyText.set($event)" [attr.aria-label]="'food.amount' | t" />
          <span class="unit-name">{{ i18n.name(units()[unitIdx()].label) }}</span>
        </div>
        <div class="units">
          @for (u of units(); track $index) {
            <button type="button" class="chip" [class.on]="unitIdx() === $index" (click)="setUnit($index)">
              {{ i18n.name(u.label) }}@if ($index) {<span class="muted"> · {{ i18n.num(u.g / u.amount) }} {{ 'unit.g' | t }}</span>}
            </button>
          }
        </div>
        <div class="preview num">
          <b>{{ i18n.num(gramsOut()) }} {{ 'unit.g' | t }}</b>
          <span>{{ i18n.num(per('kcal')) }} {{ 'unit.kcal' | t }}</span>
          <span><i class="dot" style="background: var(--protein)"></i>{{ i18n.num(per('protein'), 1) }}</span>
          <span><i class="dot" style="background: var(--fat)"></i>{{ i18n.num(per('fat'), 1) }}</span>
          <span><i class="dot" style="background: var(--carbs)"></i>{{ i18n.num(per('carbs'), 1) }}</span>
        </div>
        <button type="button" class="btn primary block" [disabled]="!(gramsOut() > 0)" (click)="confirm()">{{ confirmKey() | t }}</button>
      }
    </app-sheet>
  `,
  styles: `
    .search-box {
      display: flex;
      align-items: center;
      gap: 8px;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 999px;
      padding: 0 14px;
      color: var(--ink-3);
      margin-bottom: 10px;
      input {
        flex: 1;
        border: 0;
        outline: none;
        background: none;
        padding: 11px 0;
        color: var(--ink);
        min-width: 0;
      }
    }
    .gh {
      margin: 12px 2px 6px;
    }
    .list {
      padding: 2px 12px;
    }
    .hit {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 9px 0;
      border: 0;
      border-bottom: 1px solid var(--line);
      background: none;
      text-align: left;
      &:last-child {
        border-bottom: 0;
      }
    }
    .tile {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      background: var(--surface-2);
      display: grid;
      place-items: center;
      font-size: 19px;
      flex: none;
      &.big {
        width: 44px;
        height: 44px;
        font-size: 25px;
        border-radius: 12px;
      }
    }
    .nm {
      flex: 1;
      min-width: 0;
      font-size: 14.5px;
    }
    .grow {
      flex: 1;
      min-width: 0;
    }
    .head {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 14px;
    }
    .qty-row {
      display: flex;
      align-items: baseline;
      gap: 8px;
      border: 1.5px solid var(--ink);
      border-radius: 14px;
      padding: 6px 14px;
      background: var(--surface);
    }
    .qty {
      flex: 1;
      min-width: 0;
      border: 0;
      outline: none;
      background: none;
      font-size: 26px;
      font-weight: 750;
      padding: 4px 0;
    }
    .unit-name {
      color: var(--ink-3);
      font-weight: 600;
      white-space: nowrap;
    }
    .units {
      display: flex;
      gap: 6px;
      overflow-x: auto;
      margin: 10px -16px 0;
      padding: 0 16px 2px;
      scrollbar-width: none;
      .chip {
        flex: none;
        white-space: nowrap;
      }
      .chip.on .muted {
        color: inherit;
        opacity: 0.7;
      }
    }
    .preview {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 14px;
      margin: 16px 2px;
      font-size: 14px;
      .dot {
        width: 8px;
        height: 8px;
        margin-right: 5px;
      }
    }
  `,
})
export class IngredientSheet implements OnInit {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);

  /** Open on this food's amount step (changing an existing ingredient). */
  readonly food = input<Food | null>(null);
  readonly startGrams = input(100);
  readonly startUnit = input<{ amount: number; label: Text } | undefined>();
  /** A recipe that must not appear (the one being edited). */
  readonly excludeId = input('');
  readonly confirmKey = input('common.add');
  readonly picked = output<IngredientPick>();
  readonly closed = output<void>();

  protected readonly query = signal('');
  protected readonly sel = signal<Food | null>(null);
  protected readonly qtyText = signal('100');
  protected readonly unitIdx = signal(0);

  protected readonly units = computed(() => [GRAM, ...(this.sel()?.portions ?? [])]);
  protected readonly qty = computed(() => parseNum(this.qtyText()) ?? 0);
  protected readonly gramsOut = computed(() => {
    const u = this.units()[this.unitIdx()];
    return this.qty() * (u.g / u.amount);
  });
  protected get per100() {
    return this.sel()?.liquid ? 'recipe.ing.per100ml' : 'recipe.ing.per100g';
  }

  protected readonly title = computed(() => (this.sel() ? this.i18n.t('recipe.ing.amount') : this.i18n.t('recipe.addIngredient')));

  protected readonly groups = computed(() => {
    const q = this.query().trim();
    const ex = this.excludeId();
    const ok = (f: Food) => f.id !== ex;
    if (q) return [{ key: 'recipe.ing.results', items: this.data.foodsDb.search(q, this.data.usage(), 30).map((h) => h.food).filter(ok) }];
    const mine = this.data.foodsDb.userFoods().filter((f) => f.source !== 'off' && ok(f)).slice(0, 8);
    const seen = new Set(mine.map((f) => f.id));
    const recent = this.data.historyFoods().filter((f) => ok(f) && !seen.has(f.id)).slice(0, 12);
    return [
      { key: 'recipe.ing.mine', items: mine },
      { key: 'recipe.ing.recent', items: recent },
    ];
  });

  ngOnInit() {
    const f = this.food();
    if (f) this.select(f, this.startGrams(), this.startUnit());
  }

  protected emoji(f: Food) {
    return foodEmoji(f);
  }

  protected select(f: Food, grams?: number, unit?: { amount: number; label: Text }) {
    this.sel.set(f);
    const idx = unit ? f.portions.findIndex((p) => p.label.en === unit.label.en) + 1 : 0;
    if (idx > 0 && unit) {
      this.unitIdx.set(idx);
      this.qtyText.set(numText(unit.amount, this.i18n.lang() === 'uk'));
    } else {
      this.unitIdx.set(0);
      this.qtyText.set(numText(grams ?? 100, this.i18n.lang() === 'uk'));
    }
  }

  protected setUnit(i: number) {
    const g = this.gramsOut();
    this.unitIdx.set(i);
    // keep the same weight when switching to grams, otherwise 1 unit
    const q = i === 0 ? Math.round(g) || 100 : 1;
    this.qtyText.set(numText(q, this.i18n.lang() === 'uk'));
  }

  protected per(key: string): number {
    return ((this.sel()?.n[key] ?? 0) * this.gramsOut()) / 100;
  }

  protected confirm() {
    const food = this.sel();
    if (!food || !(this.gramsOut() > 0)) return;
    const i = this.unitIdx();
    this.picked.emit({
      food,
      grams: Math.round(this.gramsOut() * 10) / 10,
      unit: i ? { amount: this.qty(), label: this.units()[i].label } : undefined,
    });
  }
}
