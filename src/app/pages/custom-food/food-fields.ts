import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { groupColor, nutrientColor } from '../../core/colors';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { MICROS, MICRO_GROUPS } from '../../core/micros';
import { isNative, scanNative } from '../../core/native';
import { Icon } from '../../shared/icon';
import { EmojiSheet } from '../recipes/emoji-sheet';
import { BarcodeSheet } from './barcode-sheet';
import { FoodForm, MAIN_KEYS } from './food-form';

/** Step 1: emoji, name, brand, barcode. */
@Component({
  selector: 'app-food-general',
  imports: [TPipe, Icon, FormsModule, EmojiSheet, BarcodeSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../recipes/flow.scss',
  template: `
    <div class="row" style="align-items: flex-end; margin-bottom: 12px">
      <button type="button" class="emoji-btn" (click)="emojiOpen.set(true)" [attr.aria-label]="'recipe.emoji.title' | t">
        {{ form().emoji() || auto() }}
        <span class="pen"><app-icon name="edit" [size]="11" /></span>
      </button>
      <label class="field grow" style="margin: 0">
        <span class="spread">{{ 'cf.name' | t }} <em class="muted small" style="font-style: normal">{{ 'recipe.w.required' | t }}</em></span>
        <input class="input" [ngModel]="form().name()" (ngModelChange)="form().name.set($event)" [placeholder]="'cf.namePh' | t" maxlength="100" />
      </label>
    </div>
    <label class="field">
      <span>{{ 'cf.brand' | t }}</span>
      <input class="input" [ngModel]="form().brand()" (ngModelChange)="form().brand.set($event)" maxlength="100" />
    </label>
    <label class="field">
      <span>{{ 'cf.barcode' | t }}</span>
      <div class="row">
        <input class="input num grow" type="text" inputmode="numeric" [ngModel]="form().barcode()" (ngModelChange)="form().barcode.set($event)" maxlength="32" />
        <button type="button" class="icon-btn" style="width: 46px; height: 46px" (click)="scan()" [attr.aria-label]="'cf.scan' | t"><app-icon name="scan" [size]="19" /></button>
      </div>
      @if (scanFailed()) {
        <div class="hint">{{ 'cf.scan.error' | t }}</div>
      }
      @if (duplicate(); as d) {
        <div class="hint">{{ 'cf.barcode.dup' | t: { name: i18n.name(d.name) } }}</div>
      }
    </label>

    @if (emojiOpen()) {
      <app-emoji-sheet [value]="form().emoji()" (picked)="form().emoji.set($event); emojiOpen.set(false)" (closed)="emojiOpen.set(false)" />
    }
    @if (scanOpen()) {
      <app-barcode-sheet (scanned)="form().barcode.set($event); scanOpen.set(false)" (closed)="scanOpen.set(false)" />
    }
  `,
})
export class FoodGeneralFields {
  protected readonly i18n = inject(I18n);
  private readonly data = inject(DataService);
  readonly form = input.required<FoodForm>();
  protected readonly emojiOpen = signal(false);
  protected readonly scanOpen = signal(false);
  protected readonly scanFailed = signal(false);

  protected readonly auto = computed(() => this.form().autoEmoji());
  protected readonly duplicate = computed(() => {
    const code = this.form().barcode().trim();
    if (code.length < 6) return null;
    const me = this.form().base?.id;
    return this.data.foodsDb.userFoods().find((f) => f.barcode === code && f.id !== me) ?? null;
  });

  protected async scan() {
    this.scanFailed.set(false);
    if (isNative()) {
      try {
        const code = await scanNative();
        if (code) this.form().barcode.set(code);
      } catch {
        this.scanFailed.set(true);
      }
    } else if ((globalThis as { BarcodeDetector?: unknown }).BarcodeDetector !== undefined) this.scanOpen.set(true);
    else this.scanFailed.set(true);
  }
}

/** Step 2: what the values are for + optional portion. */
@Component({
  selector: 'app-food-serving',
  imports: [TPipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../recipes/flow.scss',
  template: `
    <div class="label" style="margin-bottom: 8px; font-size: 14px">{{ 'cf.basis.q' | t }}</div>
    <div class="seg">
      <button type="button" [class.on]="form().basis() === 'serving'" (click)="form().basis.set('serving')">{{ 'cf.basis.serving' | t }}</button>
      <button type="button" [class.on]="form().basis() === 'g'" (click)="form().basis.set('g')">{{ 'cf.basis.100g' | t }}</button>
      <button type="button" [class.on]="form().basis() === 'ml'" (click)="form().basis.set('ml')">{{ 'cf.basis.100ml' | t }}</button>
    </div>
    <div class="sub-title">{{ 'cf.portion.title' | t }}</div>
    <label class="field">
      <span class="spread">
        {{ (form().basis() === 'ml' ? 'cf.portion.volume' : 'cf.portion.weight') | t }}
        @if (form().basis() === 'serving') {
          <em class="muted small" style="font-style: normal">{{ 'recipe.w.required' | t }}</em>
        }
      </span>
      <div class="suffix">
        <input class="input num" type="text" inputmode="decimal" [ngModel]="form().portionG()" (ngModelChange)="form().portionG.set($event)" />
        <span class="sfx">{{ (form().basis() === 'ml' ? 'cf.unit.ml' : 'unit.g') | t }}</span>
      </div>
    </label>
    <div class="field" style="margin-bottom: 0">
      <span>{{ 'cf.portion.desc' | t }}</span>
      <div class="row">
        <input class="input num" style="width: 76px; text-align: center" type="text" inputmode="decimal" [ngModel]="form().portionQty()" (ngModelChange)="form().portionQty.set($event)" [attr.aria-label]="'cf.portion.qty' | t" />
        <input class="input grow" [ngModel]="form().portionName()" (ngModelChange)="form().portionName.set($event)" [placeholder]="'cf.portion.namePh' | t" maxlength="40" />
      </div>
      <div class="hint">{{ 'cf.portion.example' | t }}</div>
    </div>
    <div class="note" style="margin-top: 14px">{{ 'cf.portion.info' | t }}</div>
  `,
})
export class FoodServingFields {
  readonly form = input.required<FoodForm>();
}

interface Row {
  key: string;
  label: string;
  indent: boolean;
  unit: string;
  hint: string;
  color: string;
}

/** Step 3: energy, macros and (behind "Detail") all micronutrients. */
@Component({
  selector: 'app-food-nutrition',
  imports: [TPipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../recipes/flow.scss',
  template: `
    <div class="head">
      <div class="label">{{ 'cf.n.for' | t }}</div>
      <div class="what">{{ what() }}</div>
    </div>
    <div class="card tbl">
      <div class="r energy">
        <span class="nm"><i class="rd" style="background: var(--kcal)"></i>{{ 'cf.n.energy' | t }}</span>
        <input class="v num" type="text" inputmode="decimal" [placeholder]="energyHint()" [ngModel]="form().vals()['kcal'] ?? ''" (ngModelChange)="form().setVal('kcal', $event)" [attr.aria-label]="'cf.n.energy' | t" />
        <span class="seg unitseg">
          <button type="button" [class.on]="form().energyUnit() === 'kcal'" (click)="form().setEnergyUnit('kcal')">{{ 'unit.kcal' | t }}</button>
          <button type="button" [class.on]="form().energyUnit() === 'kj'" (click)="form().setEnergyUnit('kj')">{{ 'cf.n.kj' | t }}</button>
        </span>
      </div>
      @for (r of main; track r.key) {
        <label class="r" [class.in]="r.indent">
          <span class="nm"><i class="rd" [style.background]="r.color"></i>{{ r.label | t }}</span>
          <input class="v num" type="text" inputmode="decimal" [placeholder]="r.hint | t" [ngModel]="form().vals()[r.key] ?? ''" (ngModelChange)="form().setVal(r.key, $event)" />
          <span class="u">{{ i18n.unit(r.unit) }}</span>
        </label>
      }
    </div>

    <button type="button" class="btn block" style="margin: 14px 0" (click)="detail.set(!detail())">
      {{ (detail() ? 'cf.n.hideDetail' : 'cf.n.detail') | t }}
    </button>
    @if (detail()) {
      @for (g of groups; track g.group) {
        <div class="sub-title gt"><i class="rd" [style.background]="g.color"></i>{{ 'micro.group.' + g.group | t }}</div>
        <div class="card tbl">
          @for (r of g.rows; track r.key) {
            <label class="r">
              <span class="nm">{{ i18n.name(r.name) }}</span>
              <input class="v num" type="text" inputmode="decimal" [placeholder]="'cf.n.optional' | t" [ngModel]="form().vals()[r.key] ?? ''" (ngModelChange)="form().setVal(r.key, $event)" />
              <span class="u">{{ i18n.unit(r.unit) }}</span>
            </label>
          }
        </div>
      }
    }
  `,
  styles: `
    .head {
      margin: 0 2px 10px;
      .what {
        font-family: var(--display);
        font-stretch: 112%;
        font-size: 17px;
        font-weight: 750;
      }
    }
    .tbl {
      padding: 2px 14px;
    }
    .r {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 0;
      border-bottom: 1px solid var(--line);
      &:last-child {
        border-bottom: 0;
      }
      &.in .nm {
        padding-left: 16px;
        color: var(--ink-2);
      }
    }
    .nm {
      flex: 1;
      min-width: 0;
    }
    .rd {
      display: inline-block;
      width: 8px;
      height: 8px;
      margin-right: 8px;
      border-radius: 50%;
      vertical-align: middle;
    }
    .gt {
      margin-top: 14px;
      font-size: 15px;
    }
    .v {
      width: 104px;
      text-align: right;
      border: 1px solid var(--line);
      background: var(--surface);
      border-radius: var(--radius-s);
      padding: 8px 10px;
      outline: none;
      &:focus {
        border-color: var(--ink-3);
      }
    }
    .u {
      width: 34px;
      color: var(--ink-3);
      font-size: 13px;
    }
    .energy .v {
      width: 96px;
    }
    .unitseg {
      width: 100px;
      padding: 2px;
      button {
        padding: 6px 4px;
        font-size: 12.5px;
      }
    }
  `,
})
export class FoodNutritionFields {
  protected readonly i18n = inject(I18n);
  readonly form = input.required<FoodForm>();
  protected readonly detail = signal(false);

  protected readonly main: Row[] = [
    { key: 'protein', label: 'macro.protein', indent: false, unit: 'g', hint: 'cf.n.recommended', color: nutrientColor('protein') },
    { key: 'fat', label: 'macro.fat', indent: false, unit: 'g', hint: 'cf.n.recommended', color: nutrientColor('fat') },
    { key: 'satFat', label: 'cf.n.sat', indent: true, unit: 'g', hint: 'cf.n.optional', color: nutrientColor('satFat') },
    { key: 'carbs', label: 'macro.carbs', indent: false, unit: 'g', hint: 'cf.n.recommended', color: nutrientColor('carbs') },
    { key: 'fiber', label: 'cf.n.fiber', indent: true, unit: 'g', hint: 'cf.n.optional', color: nutrientColor('fiber') },
    { key: 'sugar', label: 'cf.n.sugar', indent: true, unit: 'g', hint: 'cf.n.optional', color: nutrientColor('sugar') },
  ];

  protected readonly groups = MICRO_GROUPS.map((group) => ({
    group,
    color: groupColor(group),
    rows: MICROS.filter((m) => m.group === group && !(MAIN_KEYS as readonly string[]).includes(m.key)),
  })).filter((g) => g.rows.length);

  protected readonly what = computed(() => {
    const b = this.form().basis();
    if (b === 'g') return this.i18n.t('cf.n.per100g');
    if (b === 'ml') return this.i18n.t('cf.n.per100ml');
    const g = this.form().portionWeight();
    return g ? this.i18n.t('cf.n.perServingG', { g: this.i18n.num(g, g % 1 ? 1 : 0) }) : this.i18n.t('cf.n.perServing');
  });

  protected energyHint(): string {
    const k = this.form().kcalFromMacros();
    return k === null ? this.i18n.t('cf.n.recommended') : '≈ ' + this.i18n.num(Math.round(k));
  }
}
