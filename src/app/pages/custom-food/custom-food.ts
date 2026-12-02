import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { UiService } from '../../core/ui.service';
import { Icon } from '../../shared/icon';
import { Sheet } from '../../shared/sheet';
import { detachFromLog, goBack, usedCount } from '../recipes/util';
import { FoodGeneralFields, FoodNutritionFields, FoodServingFields } from './food-fields';
import { FoodForm } from './food-form';

/**
 * Own foods:
 * - /food/new                 3-step wizard (about, portion, nutrition); `?barcode=` prefills the code
 * - /food/new?copy=<foodId>   "To custom": one-page form prefilled from any food, saves a new own food
 * - /food/:id/edit            the same one-page form editing an own food (with Delete)
 */
@Component({
  selector: 'app-custom-food',
  imports: [TPipe, Icon, Sheet, FoodGeneralFields, FoodServingFields, FoodNutritionFields],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../recipes/flow.scss',
  template: `
    <div class="screen">
      <div class="top">
        <div class="top-row">
          <button type="button" class="icon-btn" (click)="close()" [attr.aria-label]="'common.close' | t"><app-icon name="close" [size]="18" /></button>
          <h1>{{ titleKey() | t }}</h1>
        </div>
        @if (mode === 'new') {
          <div class="bars" aria-hidden="true">
            <i class="on"></i>
            <i [class.on]="step() >= 1"></i>
            <i [class.on]="step() >= 2"></i>
          </div>
        }
      </div>

      <div class="scroll">
        <div class="inner">
          @if (missing) {
            <p class="muted">{{ 'cf.notFound' | t }}</p>
          } @else if (mode === 'new') {
            @switch (step()) {
              @case (0) {
                <h2 class="step-title">{{ 'cf.step.general' | t }}</h2>
                <app-food-general [form]="form" />
              }
              @case (1) {
                <h2 class="step-title">{{ 'cf.step.serving' | t }}</h2>
                <app-food-serving [form]="form" />
              }
              @default {
                <h2 class="step-title">{{ 'cf.step.nutrition' | t }}</h2>
                <app-food-nutrition [form]="form" />
              }
            }
          } @else {
            @if (mode === 'copy' && form.base; as src) {
              <div class="note" style="margin-top: 0">{{ 'cf.copyNote' | t: { name: i18n.name(src.name) } }}</div>
            }
            <h2 class="sub-title" style="margin-top: 8px">{{ 'cf.step.general' | t }}</h2>
            <app-food-general [form]="form" />
            <h2 class="sub-title">{{ 'cf.step.serving' | t }}</h2>
            <app-food-serving [form]="form" />
            <h2 class="sub-title">{{ 'cf.step.nutrition' | t }}</h2>
            <app-food-nutrition [form]="form" />
            @if (!form.valid()) {
              <div class="note">{{ (form.generalOk() ? 'cf.needPortion' : 'cf.needName') | t }}</div>
            }
          }
        </div>
      </div>

      @if (!missing) {
        <div class="foot">
          <div class="foot-in">
            @if (mode === 'new') {
              @if (step() === 0) {
                <button type="button" class="btn primary" [disabled]="!form.generalOk()" (click)="step.set(1)">{{ 'recipe.w.next' | t }} <app-icon name="right" [size]="16" /></button>
              } @else if (step() === 1) {
                <button type="button" class="icon-btn" (click)="step.set(0)" [attr.aria-label]="'common.back' | t"><app-icon name="left" [size]="18" /></button>
                <button type="button" class="btn primary" [disabled]="!form.servingOk()" (click)="step.set(2)">{{ 'recipe.w.next' | t }} <app-icon name="right" [size]="16" /></button>
              } @else {
                <button type="button" class="icon-btn" (click)="step.set(1)" [attr.aria-label]="'common.back' | t"><app-icon name="left" [size]="18" /></button>
                <button type="button" class="btn" [disabled]="!form.valid()" (click)="save(false)">{{ 'recipe.w.create' | t }}</button>
                <button type="button" class="btn primary" [disabled]="!form.valid()" (click)="save(true)">{{ 'recipe.w.createAdd' | t }}</button>
              }
            } @else {
              @if (mode === 'edit') {
                <button type="button" class="icon-btn" (click)="confirmDelete.set(true)" [attr.aria-label]="'common.delete' | t"><app-icon name="trash" [size]="18" /></button>
              }
              <button type="button" class="btn" [disabled]="!form.valid()" (click)="save(false)">{{ (mode === 'edit' ? 'common.save' : 'recipe.w.create') | t }}</button>
              <button type="button" class="btn primary" [disabled]="!form.valid()" (click)="save(true)">{{ (mode === 'edit' ? 'recipe.w.saveAdd' : 'recipe.w.createAdd') | t }}</button>
            }
          </div>
        </div>
      }
    </div>

    @if (confirmClose()) {
      <app-sheet [title]="'recipe.discard.title' | t" (closed)="confirmClose.set(false)">
        <p class="muted" style="margin-top: 0">{{ 'recipe.discard.text' | t }}</p>
        <div class="grid-2">
          <button type="button" class="btn" (click)="confirmClose.set(false)">{{ 'recipe.discard.keep' | t }}</button>
          <button type="button" class="btn primary" (click)="leave()">{{ 'recipe.discard.ok' | t }}</button>
        </div>
      </app-sheet>
    }
    @if (confirmDelete()) {
      <app-sheet [title]="'cf.deleteTitle' | t" (closed)="confirmDelete.set(false)">
        <p class="muted" style="margin-top: 0">
          {{ 'cf.deleteText' | t }}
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
})
export class CustomFoodPage implements OnInit {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  private readonly router = inject(Router);
  private readonly ui = inject(UiService);

  /** Route param of /food/:id/edit. */
  readonly id = input<string>();
  /** `?copy=<foodId>`: make a new own food from this one. */
  readonly copy = input<string>();
  /** `?barcode=`: prefill the barcode of a new food. */
  readonly barcode = input<string>();

  protected readonly form = new FoodForm(() => this.i18n.lang() === 'uk');
  protected readonly step = signal(0);
  protected readonly confirmClose = signal(false);
  protected readonly confirmDelete = signal(false);

  protected mode: 'new' | 'copy' | 'edit' = 'new';
  protected missing = false;
  private initial = '';
  private leaving = false;

  protected readonly used = computed(() => (this.confirmDelete() ? usedCount(this.data, this.id() ?? '') : 0));
  protected readonly titleKey = computed(() => (this.mode === 'edit' ? 'cf.title.edit' : this.mode === 'copy' ? 'cf.title.copy' : 'cf.title.new'));

  ngOnInit() {
    const id = this.id();
    const copy = this.copy();
    if (id) {
      this.mode = 'edit';
      const f = this.data.food(id);
      if (!f || f.source !== 'mine') this.missing = true;
      else this.form.fill(f, false);
    } else if (copy) {
      this.mode = 'copy';
      const f = this.data.food(copy);
      if (!f) this.missing = true;
      else this.form.fill(f, true);
    } else {
      this.form.barcode.set((this.barcode() ?? '').trim());
    }
    this.initial = this.form.snapshot();
  }

  protected close() {
    if (!this.missing && this.form.snapshot() !== this.initial) this.confirmClose.set(true);
    else this.leave();
  }

  protected leave() {
    this.leaving = true;
    this.confirmClose.set(false);
    goBack(this.router);
  }

  protected save(andAdd: boolean) {
    if (!this.form.valid() || this.leaving) return;
    const food = this.form.toFood(this.mode);
    this.data.saveFood(food);
    this.leaving = true;
    if (andAdd) {
      const p = food.portions[0];
      this.ui.stage.update((l) => [
        ...l,
        p ? { foodId: food.id, grams: p.g, unit: { amount: p.amount, label: p.label } } : { foodId: food.id, grams: 100 },
      ]);
      this.router.navigate(['/food'], { queryParams: { add: 'plate' }, replaceUrl: true });
    } else goBack(this.router);
  }

  protected remove() {
    const id = this.id();
    if (!id) return;
    this.leaving = true;
    detachFromLog(this.data, id, this.i18n.lang());
    this.data.removeFood(id);
    this.confirmDelete.set(false);
    goBack(this.router);
  }
}
