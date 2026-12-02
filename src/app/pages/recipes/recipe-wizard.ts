import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { nutrientColor } from '../../core/colors';
import { DataService, uid } from '../../core/data.service';
import { draftEmoji, foodEmoji } from '../../core/foods.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Food } from '../../core/models';
import { MICROS } from '../../core/micros';
import { UiService } from '../../core/ui.service';
import { Icon } from '../../shared/icon';
import { Sheet } from '../../shared/sheet';
import { EmojiSheet } from './emoji-sheet';
import { IngredientPick, IngredientSheet } from './ingredient-sheet';
import { SERVING, goBack, nutDigits, numText, parseNum, round1 } from './util';

interface Item {
  key: string;
  food: Food;
  grams: number;
  unit?: IngredientPick['unit'];
}

interface Step {
  key: string;
  text: string;
}

/** Key micronutrients shown in the preview; the rest sit behind "all". */
const KEY_MICROS = ['fiber', 'sugar', 'satFat', 'sodium', 'potassium', 'calcium'];

/**
 * Recipe wizard: /recipe/new and /recipe/:id/edit.
 * Step 1 = name, servings, ingredients, nutrition preview. Step 2 = preparation (optional).
 * Query for a new recipe from the diary selection: ?date=<iso>&ids=<entryId,entryId>.
 */
@Component({
  selector: 'app-recipe-wizard',
  imports: [TPipe, Icon, Sheet, FormsModule, EmojiSheet, IngredientSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './flow.scss',
  template: `
    <div class="screen">
      <div class="top">
        <div class="top-row">
          <button type="button" class="icon-btn" (click)="close()" [attr.aria-label]="'common.close' | t"><app-icon name="close" [size]="18" /></button>
          <h1>{{ (editing ? 'recipe.w.titleEdit' : 'recipe.w.titleNew') | t }}</h1>
        </div>
        <div class="bars" aria-hidden="true">
          <i class="on"></i>
          <i [class.on]="step() === 1"></i>
        </div>
      </div>

      <div class="scroll">
        <div class="inner">
          @if (missing) {
            <p class="muted">{{ 'recipe.notFound' | t }}</p>
          } @else if (step() === 0) {
            <h2 class="step-title">{{ 'recipe.w.build' | t }}</h2>

            <div class="row" style="align-items: flex-end; margin-bottom: 12px">
              <button type="button" class="emoji-btn" (click)="emojiOpen.set(true)" [attr.aria-label]="'recipe.emoji.title' | t">
                {{ emoji() || autoEmoji() }}
                <span class="pen"><app-icon name="edit" [size]="11" /></span>
              </button>
              <label class="field grow" style="margin: 0">
                <span class="spread">{{ 'recipe.name' | t }} <em class="muted small" style="font-style: normal">{{ 'recipe.w.required' | t }}</em></span>
                <input class="input" [ngModel]="name()" (ngModelChange)="name.set($event)" [placeholder]="'recipe.w.namePh' | t" maxlength="80" />
              </label>
            </div>

            <div class="spread" style="margin: 16px 0 12px">
              <div>
                <div>{{ 'recipe.servings' | t }}</div>
                <div class="muted small">{{ 'recipe.w.servingsHint' | t }}</div>
              </div>
              <div class="stepper">
                <button type="button" class="icon-btn" (click)="bumpServings(-1)" [attr.aria-label]="'recipe.w.less' | t"><app-icon name="minus" [size]="16" /></button>
                <input type="text" inputmode="decimal" [ngModel]="servText()" (ngModelChange)="servText.set($event)" [attr.aria-label]="'recipe.servings' | t" />
                <button type="button" class="icon-btn" (click)="bumpServings(1)" [attr.aria-label]="'recipe.w.more' | t"><app-icon name="plus" [size]="16" /></button>
              </div>
            </div>

            <label class="field">
              <span>{{ 'recipe.w.total' | t }}</span>
              <div class="suffix">
                <input class="input num" type="text" inputmode="decimal" [placeholder]="i18n.num(rawGrams())" [ngModel]="cookedText()" (ngModelChange)="cookedText.set($event)" />
                <span class="sfx">{{ 'unit.g' | t }}</span>
              </div>
              <div class="hint">{{ 'recipe.w.totalHint' | t }}</div>
            </label>

            <div class="spread sub-title">
              <span>{{ 'recipe.ingredients' | t }}</span>
              <button type="button" class="btn primary" style="padding: 8px 14px" (click)="adding.set(true)">
                <app-icon name="plus" [size]="15" /> {{ 'recipe.w.addIng' | t }}
              </button>
            </div>
            <div class="muted small num" style="margin: -4px 2px 8px">{{ 'recipe.w.ingWeight' | t: { g: i18n.num(rawGrams()) } }}</div>
            @if (skipped > 0) {
              <div class="note">{{ (editing ? 'recipe.w.missing' : 'recipe.w.skipped') | t: { n: skipped } }}</div>
            }
            @if (items().length) {
              <div class="card ings">
                @for (it of items(); track it.key) {
                  <div class="ing">
                    <span class="tile">{{ emojiOf(it.food) }}</span>
                    <button type="button" class="ing-main" (click)="changing.set(it)">
                      <span class="nm">{{ i18n.name(it.food.name) }}</span>
                      <span class="muted small num">
                        {{ i18n.num(of(it, 'kcal')) }} {{ 'unit.kcal' | t }} · {{ 'macro.p' | t }} {{ i18n.num(of(it, 'protein')) }} · {{ 'macro.f' | t }}
                        {{ i18n.num(of(it, 'fat')) }} · {{ 'macro.c' | t }} {{ i18n.num(of(it, 'carbs')) }}
                      </span>
                    </button>
                    <button type="button" class="amt" (click)="changing.set(it)">
                      <b class="num">{{ amountText(it) }}</b>
                      @if (it.unit) {
                        <span class="muted small num">{{ i18n.num(it.grams) }} {{ 'unit.g' | t }}</span>
                      }
                    </button>
                    <button type="button" class="icon-btn sm" (click)="removeItem(it.key)" [attr.aria-label]="'common.delete' | t"><app-icon name="close" [size]="14" /></button>
                  </div>
                }
              </div>
            } @else {
              <p class="muted small" style="margin: 4px 2px 10px">{{ 'recipe.empty' | t }}</p>
            }

            <div class="spread sub-title">
              <span>{{ 'recipe.w.nutrition' | t }}</span>
              <div class="seg" style="min-width: 190px">
                <button type="button" [class.on]="view() === 'serving'" (click)="view.set('serving')">{{ 'recipe.w.serving' | t }}</button>
                <button type="button" [class.on]="view() === 'recipe'" (click)="view.set('recipe')">{{ 'recipe.w.whole' | t }}</button>
              </div>
            </div>
            <div class="card">
              <div class="nut-head">
                <div>
                  <b class="big-num" style="font-size: 34px; line-height: 1">{{ i18n.num(cur().kcal) }}</b>
                  <span class="muted small"> {{ 'unit.kcal' | t }}</span>
                </div>
                @for (m of macros; track m) {
                  <div class="mac">
                    <span class="pct" [style.background]="'var(--' + m + ')'">{{ i18n.num(share(m)) }}%</span>
                    <b class="num">{{ i18n.num(cur()[m], 1) }}</b>
                    <span class="muted small">{{ 'macro.' + m | t }}</span>
                  </div>
                }
              </div>
              <div class="muted small num" style="margin-top: 8px">
                {{ view() === 'serving' ? ('recipe.w.perServingG' | t: { g: i18n.num(servingGrams()) }) : ('recipe.w.wholeG' | t: { g: i18n.num(totalGrams()) }) }}
              </div>
              @if (microRows().length) {
                <div class="divider"></div>
                @for (r of shownMicros(); track r.key) {
                  <div class="list-row" style="padding: 7px 0">
                    <span>{{ i18n.name(r.name) }}</span>
                    <span class="num muted">{{ i18n.num(r.value, r.digits) }} {{ i18n.unit(r.unit) }}</span>
                  </div>
                }
                @if (microRows().length > shownMicros().length || allMicros()) {
                  <button type="button" class="link" style="margin-top: 6px" (click)="allMicros.set(!allMicros())">
                    {{ (allMicros() ? 'recipe.w.fewer' : 'recipe.w.allMicros') | t: { n: microRows().length } }}
                  </button>
                }
              }
            </div>
          } @else {
            <h2 class="step-title">{{ 'recipe.w.prep' | t }}</h2>
            <div class="grid-2">
              <label class="field">
                <span>{{ 'recipe.w.prepTime' | t }}</span>
                <div class="suffix">
                  <input class="input num" type="text" inputmode="numeric" [ngModel]="prepText()" (ngModelChange)="prepText.set($event)" />
                  <span class="sfx">{{ 'recipe.w.min' | t }}</span>
                </div>
              </label>
              <label class="field">
                <span>{{ 'recipe.w.cookTime' | t }}</span>
                <div class="suffix">
                  <input class="input num" type="text" inputmode="numeric" [ngModel]="cookText()" (ngModelChange)="cookText.set($event)" />
                  <span class="sfx">{{ 'recipe.w.min' | t }}</span>
                </div>
              </label>
            </div>
            <label class="field">
              <span>{{ 'recipe.w.link' | t }}</span>
              <input class="input" type="url" inputmode="url" placeholder="https://" [ngModel]="link()" (ngModelChange)="link.set($event)" />
            </label>
            <label class="field">
              <span class="spread">{{ 'recipe.w.description' | t }} <em class="muted small num" style="font-style: normal">{{ description().length }}/1500</em></span>
              <textarea class="input" rows="4" maxlength="1500" [ngModel]="description()" (ngModelChange)="description.set($event)" [placeholder]="'recipe.w.descriptionPh' | t"></textarea>
            </label>

            <div class="spread sub-title">
              <span>{{ 'recipe.w.steps' | t }}</span>
              <button type="button" class="btn" style="padding: 8px 14px" (click)="addStep()">
                <app-icon name="plus" [size]="15" /> {{ 'recipe.w.addStep' | t }}
              </button>
            </div>
            @for (s of steps(); track s.key; let i = $index; let first = $first; let last = $last) {
              <div class="card step">
                <span class="badge num">{{ i + 1 }}</span>
                <textarea class="input grow" rows="2" [ngModel]="s.text" (ngModelChange)="setStep(s.key, $event)" [placeholder]="'recipe.w.stepPh' | t"></textarea>
                <div class="col">
                  <button type="button" class="icon-btn sm" [disabled]="first" (click)="moveStep(i, -1)" [attr.aria-label]="'common.up' | t"><app-icon name="up" [size]="14" /></button>
                  <button type="button" class="icon-btn sm" [disabled]="last" (click)="moveStep(i, 1)" [attr.aria-label]="'common.down' | t"><app-icon name="down" [size]="14" /></button>
                  <button type="button" class="icon-btn sm" (click)="removeStep(s.key)" [attr.aria-label]="'common.delete' | t"><app-icon name="trash" [size]="14" /></button>
                </div>
              </div>
            } @empty {
              <p class="muted small" style="margin: 2px">{{ 'recipe.w.noSteps' | t }}</p>
            }
          }
        </div>
      </div>

      <div class="foot">
        <div class="foot-in">
          @if (step() === 0) {
            <button type="button" class="btn primary" [disabled]="!canNext()" (click)="step.set(1)">{{ 'recipe.w.next' | t }} <app-icon name="right" [size]="16" /></button>
          } @else {
            <button type="button" class="icon-btn" (click)="step.set(0)" [attr.aria-label]="'common.back' | t"><app-icon name="left" [size]="18" /></button>
            <button type="button" class="btn" (click)="save(false)">{{ (editing ? 'common.save' : 'recipe.w.create') | t }}</button>
            <button type="button" class="btn primary" (click)="save(true)">{{ (editing ? 'recipe.w.saveAdd' : 'recipe.w.createAdd') | t }}</button>
          }
        </div>
      </div>
    </div>

    @if (emojiOpen()) {
      <app-emoji-sheet [value]="emoji()" (picked)="emoji.set($event); emojiOpen.set(false)" (closed)="emojiOpen.set(false)" />
    }
    @if (adding()) {
      <app-ingredient-sheet [excludeId]="existing?.id ?? ''" (picked)="addItem($event)" (closed)="adding.set(false)" />
    }
    @if (changing(); as it) {
      <app-ingredient-sheet
        [food]="it.food"
        [startGrams]="it.grams"
        [startUnit]="it.unit"
        confirmKey="common.done"
        (picked)="changeItem(it.key, $event)"
        (closed)="changing.set(null)"
      />
    }
    @if (confirmClose()) {
      <app-sheet [title]="'recipe.discard.title' | t" (closed)="confirmClose.set(false)">
        <p class="muted" style="margin-top: 0">{{ 'recipe.discard.text' | t }}</p>
        <div class="grid-2">
          <button type="button" class="btn" (click)="confirmClose.set(false)">{{ 'recipe.discard.keep' | t }}</button>
          <button type="button" class="btn primary" (click)="leave()">{{ 'recipe.discard.ok' | t }}</button>
        </div>
      </app-sheet>
    }
  `,
  styles: `
    .mdot {
      display: inline-block;
      width: 7px;
      height: 7px;
      margin: 0 8px 1px 0;
      border-radius: 50%;
      vertical-align: middle;
    }
    .ings {
      padding: 2px 12px;
    }
    .ing {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 0;
      border-bottom: 1px solid var(--line);
      &:last-child {
        border-bottom: 0;
      }
    }
    .ing-main {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 1px;
      border: 0;
      background: none;
      padding: 0;
      text-align: left;
      .nm {
        font-size: 14.5px;
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
    .amt {
      flex: none;
      min-width: 62px;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      border: 0;
      background: var(--surface-2);
      border-radius: 10px;
      padding: 5px 9px;
      line-height: 1.2;
    }
    .icon-btn.sm {
      width: 30px;
      height: 30px;
    }
    .nut-head {
      display: grid;
      grid-template-columns: 1.3fr 1fr 1fr 1fr;
      align-items: end;
      gap: 6px;
    }
    .mac {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      b {
        font-size: 17px;
      }
    }
    .step {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 12px;
    }
    .badge {
      flex: none;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      background: var(--surface-2);
      display: grid;
      place-items: center;
      font-weight: 700;
      font-size: 13px;
      margin-top: 8px;
    }
    .col {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
  `,
})
export class RecipeWizardPage implements OnInit {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  private readonly router = inject(Router);
  private readonly ui = inject(UiService);

  /** Route param of /recipe/:id/edit. */
  readonly id = input<string>();
  /** From the diary selection: day and entry ids to preload as ingredients. */
  readonly date = input<string>();
  readonly ids = input<string>();

  protected readonly macros = ['protein', 'fat', 'carbs'] as const;
  protected readonly step = signal(0);
  protected readonly view = signal<'serving' | 'recipe'>('serving');
  protected readonly allMicros = signal(false);

  protected readonly emoji = signal('');
  protected readonly name = signal('');
  protected readonly servText = signal('1');
  protected readonly cookedText = signal('');
  protected readonly items = signal<Item[]>([]);
  protected readonly prepText = signal('');
  protected readonly cookText = signal('');
  protected readonly link = signal('');
  protected readonly description = signal('');
  protected readonly steps = signal<Step[]>([]);

  protected readonly emojiOpen = signal(false);
  protected readonly adding = signal(false);
  protected readonly changing = signal<Item | null>(null);
  protected readonly confirmClose = signal(false);

  protected existing?: Food;
  protected editing = false;
  protected missing = false;
  protected skipped = 0;
  private initial = '';
  private leaving = false;

  ngOnInit() {
    const id = this.id();
    const lang = this.i18n.lang();
    if (id) {
      this.editing = true;
      const f = this.data.food(id);
      if (!f || f.source !== 'recipe' || !f.recipe) {
        this.missing = true;
        return;
      }
      this.existing = f;
      const r = f.recipe;
      this.emoji.set(f.emoji ?? '');
      this.name.set(f.name[lang]);
      this.servText.set(numText(r.servings, lang === 'uk'));
      this.cookedText.set(numText(r.cookedGrams, lang === 'uk'));
      this.prepText.set(numText(r.prepMin, lang === 'uk'));
      this.cookText.set(numText(r.cookMin, lang === 'uk'));
      this.link.set(r.link ?? '');
      this.description.set(r.description ?? '');
      this.steps.set((r.steps ?? []).map((text) => ({ key: uid(), text })));
      const list: Item[] = [];
      for (const i of r.ingredients) {
        const food = this.data.food(i.foodId);
        if (food) list.push({ key: uid(), food, grams: i.grams });
        else this.skipped++;
      }
      this.items.set(list);
    } else {
      const day = this.date();
      const ids = (this.ids() ?? '').split(',').filter(Boolean);
      if (day && ids.length) {
        const set = new Set(ids);
        const list: Item[] = [];
        for (const e of this.data.day(day).entries) {
          if (!set.has(e.id)) continue;
          const food = this.data.food(e.foodId);
          if (food && e.grams > 0) list.push({ key: uid(), food, grams: e.grams, unit: e.unit });
          else this.skipped++;
        }
        this.items.set(list);
      }
    }
    this.initial = this.snapshot();
  }

  // ---------- derived ----------

  protected readonly servings = computed(() => parseNum(this.servText()) || 1);
  protected readonly cooked = computed(() => parseNum(this.cookedText()) || null);
  protected readonly rawGrams = computed(() => this.items().reduce((s, i) => s + i.grams, 0));
  protected readonly totalGrams = computed(() => this.cooked() || this.rawGrams());
  protected readonly servingGrams = computed(() => this.totalGrams() / this.servings());
  protected readonly autoEmoji = computed(() => draftEmoji({ en: this.name().trim(), uk: this.name().trim() }, 'recipe'));
  protected readonly canNext = computed(() => !!this.name().trim() && this.items().length > 0);

  private readonly nPer100 = computed(() =>
    this.data.recipeNutrients(
      this.items().map((i) => ({ foodId: i.food.id, grams: i.grams })),
      this.cooked() ?? undefined,
    ),
  );

  /** Nutrition of one serving or of the whole recipe. */
  protected readonly cur = computed(() => {
    const k = (this.view() === 'serving' ? this.servingGrams() : this.totalGrams()) / 100;
    const n = this.nPer100();
    return { kcal: (n['kcal'] ?? 0) * k, protein: (n['protein'] ?? 0) * k, fat: (n['fat'] ?? 0) * k, carbs: (n['carbs'] ?? 0) * k };
  });

  protected readonly microRows = computed(() => {
    const k = (this.view() === 'serving' ? this.servingGrams() : this.totalGrams()) / 100;
    const n = this.nPer100();
    return MICROS.filter((m) => n[m.key] !== null && n[m.key] !== undefined && (n[m.key] as number) > 0).map((m) => {
      const value = (n[m.key] as number) * k;
      return { key: m.key, color: nutrientColor(m.key), name: m.name, unit: m.unit, value, digits: nutDigits(value) };
    });
  });

  protected readonly shownMicros = computed(() =>
    this.allMicros() ? this.microRows() : this.microRows().filter((r) => KEY_MICROS.includes(r.key)),
  );

  protected share(m: 'protein' | 'fat' | 'carbs'): number {
    const c = this.cur();
    const kcal = c.protein * 4 + c.carbs * 4 + c.fat * 9;
    return kcal ? ((c[m] * (m === 'fat' ? 9 : 4)) / kcal) * 100 : 0;
  }

  protected emojiOf(f: Food) {
    return foodEmoji(f);
  }

  protected of(it: Item, key: string): number {
    return ((it.food.n[key] ?? 0) * it.grams) / 100;
  }

  protected amountText(it: Item): string {
    if (it.unit) return `${this.i18n.num(it.unit.amount, it.unit.amount % 1 ? 1 : 0)} ${this.i18n.name(it.unit.label)}`;
    return `${this.i18n.num(it.grams, it.grams % 1 ? 1 : 0)} ${this.i18n.t('unit.g')}`;
  }

  // ---------- editing ----------

  protected bumpServings(d: number) {
    this.servText.set(numText(Math.max(1, Math.round(this.servings()) + d), this.i18n.lang() === 'uk'));
  }

  protected addItem(p: IngredientPick) {
    this.items.update((l) => [...l, { key: uid(), food: p.food, grams: p.grams, unit: p.unit }]);
    this.adding.set(false);
  }

  protected changeItem(key: string, p: IngredientPick) {
    this.items.update((l) => l.map((i) => (i.key === key ? { ...i, grams: p.grams, unit: p.unit } : i)));
    this.changing.set(null);
  }

  protected removeItem(key: string) {
    this.items.update((l) => l.filter((i) => i.key !== key));
  }

  protected addStep() {
    this.steps.update((l) => [...l, { key: uid(), text: '' }]);
  }

  protected setStep(key: string, text: string) {
    this.steps.update((l) => l.map((s) => (s.key === key ? { ...s, text } : s)));
  }

  protected removeStep(key: string) {
    this.steps.update((l) => l.filter((s) => s.key !== key));
  }

  protected moveStep(i: number, d: number) {
    this.steps.update((l) => {
      const j = i + d;
      if (j < 0 || j >= l.length) return l;
      const copy = [...l];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });
  }

  // ---------- leaving ----------

  private snapshot(): string {
    return JSON.stringify([
      this.emoji(),
      this.name(),
      this.servText(),
      this.cookedText(),
      this.items().map((i) => [i.food.id, i.grams]),
      this.prepText(),
      this.cookText(),
      this.link(),
      this.description(),
      this.steps().map((s) => s.text),
    ]);
  }

  protected close() {
    if (!this.missing && this.snapshot() !== this.initial) this.confirmClose.set(true);
    else this.leave();
  }

  protected leave() {
    this.leaving = true;
    this.confirmClose.set(false);
    goBack(this.router);
  }

  // ---------- save ----------

  protected save(andAdd: boolean) {
    if (!this.canNext() || this.leaving) return;
    const old = this.existing;
    const lang = this.i18n.lang();
    const nm = this.name().trim();
    const ingredients = this.items().map((i) => ({ foodId: i.food.id, grams: i.grams }));
    const cooked = this.cooked() ?? undefined;
    const servings = this.servings();
    const portionG = round1(this.servingGrams());
    const intOrUndef = (t: string) => {
      const v = parseNum(t);
      return v ? Math.round(v) : undefined;
    };
    const food: Food = {
      ...(old ?? {}),
      id: old?.id ?? 'recipe-' + uid(),
      name: old && old.name[lang] === nm ? old.name : { en: nm, uk: nm },
      source: 'recipe',
      emoji: this.emoji() || undefined,
      n: this.data.recipeNutrients(ingredients, cooked),
      portions: [{ g: portionG, amount: 1, label: SERVING }],
      recipe: {
        servings,
        cookedGrams: cooked,
        ingredients,
        prepMin: intOrUndef(this.prepText()),
        cookMin: intOrUndef(this.cookText()),
        link: this.link().trim() || undefined,
        description: this.description().trim() || undefined,
        steps: this.steps().map((s) => s.text.trim()).filter(Boolean),
      },
      createdAt: old?.createdAt ?? new Date().toISOString(),
    };
    this.data.saveFood(food);
    this.leaving = true;
    if (andAdd) {
      this.ui.stage.update((l) => [...l, { foodId: food.id, grams: portionG, unit: { amount: 1, label: SERVING } }]);
      const date = this.date();
      this.router.navigate(['/food'], { queryParams: { add: 'plate', ...(date ? { date } : {}) }, replaceUrl: true });
    } else goBack(this.router);
  }
}
