import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DataService, uid } from '../../core/data.service';
import { foodEmoji } from '../../core/foods.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Food } from '../../core/models';
import { UiService } from '../../core/ui.service';
import { Icon } from '../../shared/icon';
import { Sheet } from '../../shared/sheet';
import { SERVING, detachFromLog, goBack, safeLink, usedCount } from './util';

type Key = 'kcal' | 'protein' | 'fat' | 'carbs';

/** Recipe preparation view: /recipe/:id — ingredients scaled to N servings, steps, nutrition, "log N servings". */
@Component({
  selector: 'app-recipe-view',
  imports: [TPipe, Icon, Sheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './flow.scss',
  template: `
    <div class="screen">
      <div class="top">
        <div class="top-row">
          <button type="button" class="icon-btn" (click)="back()" [attr.aria-label]="'common.back' | t"><app-icon name="left" [size]="18" /></button>
          <h1>{{ recipe() ? i18n.name(recipe()!.name) : ('recipe.notFound' | t) }}</h1>
          @if (recipe()) {
            <button type="button" class="icon-btn" (click)="menu.set(true)" [attr.aria-label]="'recipe.v.menu' | t"><app-icon name="more" [size]="18" /></button>
          }
        </div>
      </div>

      @if (recipe(); as r) {
        <div class="scroll">
          <div class="inner">
            <div class="row hero">
              <span class="tile big">{{ emoji() }}</span>
              <div class="grow">
                <div class="muted small num">
                  {{ 'recipe.v.makes' | t: { n: i18n.num(info().servings, info().servings % 1 ? 1 : 0), g: i18n.num(totalGrams()) } }}
                </div>
                <div class="muted small num">{{ 'recipe.v.oneServing' | t: { g: i18n.num(servingGrams()) } }}</div>
              </div>
            </div>

            <div class="spread" style="margin: 18px 0 12px">
              <h2 class="step-title" style="margin: 0; font-size: 20px">{{ 'recipe.v.for' | t: { n: i18n.num(n()) } }}</h2>
              <div class="stepper">
                <button type="button" class="icon-btn" [disabled]="n() <= 1" (click)="n.set(n() - 1)" [attr.aria-label]="'recipe.w.less' | t"><app-icon name="minus" [size]="16" /></button>
                <b class="num cnt">{{ i18n.num(n()) }}</b>
                <button type="button" class="icon-btn" [disabled]="n() >= 99" (click)="n.set(n() + 1)" [attr.aria-label]="'recipe.w.more' | t"><app-icon name="plus" [size]="16" /></button>
              </div>
            </div>

            @if (meta().length) {
              <div class="chips" style="margin-bottom: 10px">
                @for (m of meta(); track m.key) {
                  <span class="chip">{{ m.key | t }}: {{ m.value }}</span>
                }
              </div>
            }
            @if (info().description) {
              <p class="desc">{{ info().description }}</p>
            }

            <div class="sub-title" style="margin-top: 16px">{{ 'recipe.ingredients' | t }}</div>
            <div class="ing-grid">
              @for (i of ingredients(); track $index) {
                <div class="card ing">
                  <span class="tile">{{ i.emoji }}</span>
                  <div class="grow">
                    <div class="nm">{{ i.name }}</div>
                    <div class="muted small num">{{ i18n.num(i.scaled, i.scaled < 10 && i.scaled % 1 ? 1 : 0) }} {{ 'unit.g' | t }} • {{ i18n.num(i.base) }} {{ 'unit.g' | t }}</div>
                  </div>
                </div>
              }
            </div>

            <div class="sub-title">{{ 'recipe.w.steps' | t }}</div>
            @if (info().steps?.length) {
              <ol class="steps">
                @for (s of info().steps; track $index) {
                  <li>
                    <span class="badge num">{{ $index + 1 }}</span>
                    <span class="txt">{{ s }}</span>
                  </li>
                }
              </ol>
            } @else {
              <p class="muted small">{{ 'recipe.v.noSteps' | t }}</p>
            }

            <div class="sub-title">{{ 'recipe.v.summary' | t }}</div>
            <div class="sum">
              @for (k of keys; track k) {
                <div class="card sc" [style.border-left-color]="'var(--' + k + ')'">
                  <div class="muted small">{{ 'macro.' + k | t }}</div>
                  <div>
                    <b class="big-num" style="font-size: 24px">{{ i18n.num(perServing()[k], k === 'kcal' ? 0 : 1) }}</b>
                    <span class="muted small"> {{ (k === 'kcal' ? 'unit.kcal' : 'unit.g') | t }}{{ 'recipe.v.perServ' | t }}</span>
                  </div>
                  <div class="muted small num">{{ 'recipe.v.total' | t: { v: i18n.num(total()[k], k === 'kcal' ? 0 : 1) } }}</div>
                </div>
              }
            </div>
            <p class="muted small" style="margin: 8px 2px 0">{{ 'recipe.v.perServNote' | t }}</p>

            <div class="sub-title">{{ 'amount.impact' | t }} <span class="muted small" style="font-weight: 500">· {{ 'recipe.v.forN' | t: { n: i18n.num(n()) } }}</span></div>
            <div class="card rings">
              @for (k of keys; track k) {
                <div class="ring-item">
                  <svg viewBox="0 0 36 36" aria-hidden="true">
                    <circle cx="18" cy="18" r="15" class="track" />
                    <circle cx="18" cy="18" r="15" class="fill" [style.stroke]="'var(--' + k + ')'" [attr.stroke-dasharray]="dash(k)" />
                  </svg>
                  <span class="pc num small">{{ i18n.num(impact(k)) }}%</span>
                  <span class="muted small">{{ 'macro.' + k | t }}</span>
                </div>
              }
            </div>

            @if (link(); as l) {
              <a class="card link-card" [href]="l" target="_blank" rel="noopener noreferrer">
                <span class="grow">{{ 'recipe.w.link' | t }}<span class="muted small url">{{ l }}</span></span>
                <app-icon name="right" [size]="16" />
              </a>
            }
          </div>
        </div>
        <div class="foot">
          <div class="foot-in">
            <button type="button" class="btn primary" style="padding: 14px" (click)="log()">{{ 'recipe.v.log' | t: { n: i18n.num(n()) } }}</button>
          </div>
        </div>
      } @else {
        <div class="scroll">
          <div class="inner">
            <p class="muted">{{ 'recipe.notFoundText' | t }}</p>
            <button type="button" class="btn" (click)="back()">{{ 'common.back' | t }}</button>
          </div>
        </div>
      }
    </div>

    @if (menu()) {
      <app-sheet [title]="'recipe.v.menu' | t" (closed)="menu.set(false)">
        <div class="menu">
          <button type="button" class="btn block" (click)="edit()"><app-icon name="edit" [size]="16" /> {{ 'recipe.edit' | t }}</button>
          <button type="button" class="btn block" (click)="duplicate()"><app-icon name="copy" [size]="16" /> {{ 'recipe.v.duplicate' | t }}</button>
          <button type="button" class="btn block" (click)="menu.set(false); confirmDelete.set(true)"><app-icon name="trash" [size]="16" /> {{ 'common.delete' | t }}</button>
        </div>
      </app-sheet>
    }
    @if (confirmDelete()) {
      <app-sheet [title]="'recipe.v.deleteTitle' | t" (closed)="confirmDelete.set(false)">
        <p class="muted" style="margin-top: 0">
          {{ 'recipe.v.deleteText' | t }}
          @if (used() > 0) {
            {{ 'recipe.v.deleteUsed' | t: { n: used() } }}
          }
        </p>
        <div class="grid-2">
          <button type="button" class="btn" (click)="confirmDelete.set(false)">{{ 'common.cancel' | t }}</button>
          <button type="button" class="btn primary" (click)="remove()">{{ 'common.delete' | t }}</button>
        </div>
      </app-sheet>
    }
  `,
  styles: `
    .tile.big {
      width: 52px;
      height: 52px;
      font-size: 29px;
      border-radius: 15px;
    }
    .cnt {
      min-width: 30px;
      text-align: center;
      font-size: 18px;
    }
    .desc {
      margin: 6px 2px 0;
      color: var(--ink-2);
      white-space: pre-wrap;
    }
    .ing-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .ing {
      display: flex;
      align-items: center;
      gap: 9px;
      padding: 10px;
      margin: 0 !important;
      .nm {
        font-size: 13.5px;
        font-weight: 600;
        line-height: 1.2;
        overflow: hidden;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
      }
    }
    .steps {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
      li {
        display: flex;
        gap: 12px;
        background: var(--surface);
        border-radius: var(--radius);
        padding: 12px 14px;
        box-shadow: var(--shadow);
      }
      .txt {
        flex: 1;
        min-width: 0;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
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
    }
    .sum {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .sc {
      border-left: 4px solid var(--line);
      margin: 0 !important;
      padding: 12px;
      border-radius: 6px var(--radius) var(--radius) 6px;
    }
    .rings {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
    }
    .ring-item {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      svg {
        width: 54px;
        height: 54px;
        transform: rotate(-90deg);
      }
      circle {
        fill: none;
        stroke-width: 3.5;
        stroke-linecap: round;
      }
      .track {
        stroke: var(--track);
      }
      .pc {
        position: absolute;
        top: 18px;
        font-weight: 650;
        font-size: 12px;
      }
    }
    .link-card {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 14px;
      color: var(--ink);
      text-decoration: none;
      .url {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
    .menu {
      display: flex;
      flex-direction: column;
      gap: 8px;
      .btn {
        justify-content: flex-start;
      }
    }
  `,
})
export class RecipeViewPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  private readonly router = inject(Router);
  private readonly ui = inject(UiService);

  readonly id = input<string>();

  protected readonly keys: Key[] = ['kcal', 'protein', 'fat', 'carbs'];
  protected readonly n = signal(1);
  protected readonly menu = signal(false);
  protected readonly confirmDelete = signal(false);

  protected readonly recipe = computed<Food | null>(() => {
    const f = this.data.food(this.id());
    return f && f.source === 'recipe' && f.recipe ? f : null;
  });
  protected readonly info = computed(() => this.recipe()!.recipe!);
  protected readonly emoji = computed(() => foodEmoji(this.recipe() ?? undefined));
  protected readonly used = computed(() => (this.confirmDelete() ? usedCount(this.data, this.id() ?? '') : 0));

  protected readonly rawGrams = computed(() => this.info().ingredients.reduce((s, i) => s + i.grams, 0));
  protected readonly totalGrams = computed(() => this.info().cookedGrams || this.rawGrams());
  protected readonly servingGrams = computed(() => this.totalGrams() / this.info().servings);

  protected readonly ingredients = computed(() => {
    const k = this.n() / this.info().servings;
    return this.info().ingredients.flatMap((i) => {
      const f = this.data.food(i.foodId);
      return f ? [{ name: this.i18n.name(f.name), emoji: foodEmoji(f), base: i.grams, scaled: i.grams * k }] : [];
    });
  });

  protected readonly perServing = computed(() => {
    const f = this.recipe()!.n;
    const k = this.servingGrams() / 100;
    return { kcal: (f['kcal'] ?? 0) * k, protein: (f['protein'] ?? 0) * k, fat: (f['fat'] ?? 0) * k, carbs: (f['carbs'] ?? 0) * k };
  });
  protected readonly total = computed(() => {
    const p = this.perServing();
    const n = this.n();
    return { kcal: p.kcal * n, protein: p.protein * n, fat: p.fat * n, carbs: p.carbs * n };
  });

  private readonly targets = computed(() => this.data.targets(this.data.today));

  protected impact(k: Key): number {
    return (this.total()[k] / Math.max(1, this.targets()[k])) * 100;
  }

  protected dash(k: Key): string {
    const len = 2 * Math.PI * 15;
    return `${(len * Math.min(100, this.impact(k))) / 100} ${len}`;
  }

  protected readonly meta = computed(() => {
    const r = this.info();
    const min = (v: number) => this.i18n.t('recipe.v.min', { n: this.i18n.num(v) });
    const out: { key: string; value: string }[] = [];
    if (r.prepMin) out.push({ key: 'recipe.w.prepTime', value: min(r.prepMin) });
    if (r.cookMin) out.push({ key: 'recipe.w.cookTime', value: min(r.cookMin) });
    return out;
  });

  protected readonly link = computed(() => safeLink(this.info().link));

  protected back() {
    goBack(this.router);
  }

  protected log() {
    const r = this.recipe();
    if (!r) return;
    const n = this.n();
    this.ui.stage.update((l) => [...l, { foodId: r.id, grams: Math.round(this.servingGrams() * n * 10) / 10, unit: { amount: n, label: SERVING } }]);
    this.router.navigate(['/food'], { queryParams: { add: 'plate' } });
  }

  protected edit() {
    this.menu.set(false);
    this.router.navigate(['/recipe', this.id(), 'edit']);
  }

  protected duplicate() {
    const r = this.recipe();
    if (!r) return;
    const copy: Food = {
      ...r,
      id: 'recipe-' + uid(),
      name: { en: r.name.en + ' (copy)', uk: r.name.uk + ' (копія)' },
      recipe: { ...r.recipe!, ingredients: r.recipe!.ingredients.map((i) => ({ ...i })), steps: [...(r.recipe!.steps ?? [])] },
      createdAt: new Date().toISOString(),
    };
    this.data.saveFood(copy);
    this.menu.set(false);
    this.router.navigate(['/recipe', copy.id], { replaceUrl: true });
  }

  protected remove() {
    const id = this.id();
    if (!id) return;
    detachFromLog(this.data, id, this.i18n.lang());
    this.data.removeFood(id);
    this.confirmDelete.set(false);
    goBack(this.router);
  }
}
