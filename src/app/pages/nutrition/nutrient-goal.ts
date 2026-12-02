import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DataService, addDays } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Target } from '../../core/models';
import { PageHeader } from '../../shared/page-header';
import { parseNum } from '../food/amount-picker';
import { NutrientBar } from './nutrient-bar';
import { NutrientInfo } from './nutrient-info';

type GoalType = 'auto' | 'custom' | 'none';

const str = (n: number) => String(n).replace('.', ',');

/** Goal of one micronutrient: Auto (defaults) / Custom (value, weekdays, optimal range) / None. */
@Component({
  selector: 'app-nutrient-goal',
  imports: [TPipe, FormsModule, RouterLink, PageHeader, NutrientBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .card {
      margin-top: 10px;
      h3 {
        margin: 0 0 10px;
        font-size: 15px;
        font-weight: 700;
      }
    }
    .first {
      margin-top: 0;
    }
    .week-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 0 8px;
    }
    .hint {
      margin: 0 0 12px;
    }
    .pv {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 12px;
      font-size: 14px;
      .spread {
        align-items: baseline;
      }
    }
    .about-link {
      display: block;
      text-align: center;
      margin-top: 16px;
      font-size: 14px;
      color: var(--ink-2);
    }
    .err {
      color: var(--ink-2);
      font-size: 13px;
      margin: 0 0 10px;
    }
  `,
  template: `
    <main class="page">
      <app-page-header [title]="'dash.goalTitle' | t: { name: info.name(key()) }" [back]="true" />

      <section class="card first">
        <h3>{{ 'dash.goalType' | t }}</h3>
        <div class="seg">
          <button [class.on]="type() === 'auto'" (click)="type.set('auto')">{{ 'dash.type.auto' | t }}</button>
          <button [class.on]="type() === 'custom'" (click)="type.set('custom')">{{ 'dash.type.custom' | t }}</button>
          <button [class.on]="type() === 'none'" (click)="type.set('none')">{{ 'dash.type.none' | t }}</button>
        </div>
        <p class="muted small hint" style="margin-top:10px">{{ ('dash.typeHint.' + type()) | t }}</p>

        @if (type() === 'custom') {
          <div class="field">
            <span>{{ 'targets.repeat' | t }}</span>
            <div class="seg">
              <button [class.on]="!perWeekday()" (click)="perWeekday.set(false)">{{ 'targets.everyDay' | t }}</button>
              <button [class.on]="perWeekday()" (click)="perWeekday.set(true)">{{ 'targets.perWeekday' | t }}</button>
            </div>
          </div>
          @if (!perWeekday()) {
            <label class="field">
              <span>{{ (upper() ? 'dash.dailyLimit' : 'targets.daily') | t }} ({{ unit() }})</span>
              <input class="input num" inputmode="decimal" [ngModel]="value()" (ngModelChange)="value.set($event)" />
            </label>
          } @else {
            <div class="week-grid">
              @for (d of weekdays(); track $index) {
                <label class="field">
                  <span>{{ d }}</span>
                  <input class="input num" inputmode="decimal" [ngModel]="week()[$index]" (ngModelChange)="setDay($index, $event)" />
                </label>
              }
            </div>
          }
          <div class="grid-2">
            <label class="field">
              <span>{{ 'nutrient.rangeMin' | t }}</span>
              <input class="input num" inputmode="decimal" [ngModel]="min()" (ngModelChange)="min.set($event)" />
            </label>
            <label class="field">
              <span>{{ 'nutrient.rangeMax' | t }}</span>
              <input class="input num" inputmode="decimal" [ngModel]="max()" (ngModelChange)="max.set($event)" />
            </label>
          </div>
          @if (error()) {
            <p class="err">{{ error() | t }}</p>
          }
        }
      </section>

      <section class="card">
        <h3>{{ 'dash.preview' | t }}</h3>
        <div class="pv">
          <div class="spread"><span class="muted">{{ 'dash.previewToday' | t }}</span><b class="num">{{ info.fmt(today(), key()) }} {{ unit() }}</b></div>
          <div class="spread">
            <span class="muted">{{ 'dash.target' | t }}</span>
            <b class="num">{{ targetText() }}</b>
          </div>
          @if (rangeText()) {
            <div class="spread"><span class="muted">{{ 'dash.range' | t }}</span><b class="num">{{ rangeText() }}</b></div>
          }
        </div>
        @if (preview().target !== null) {
          <app-nbar
            [value]="today()"
            [target]="preview().target"
            [min]="preview().min"
            [max]="preview().max"
            [color]="info.color(key())"
            [height]="8"
          />
        }
        <a class="about-link" routerLink="/goals/about">{{ 'dash.whatMeans' | t }}</a>
      </section>

      <button class="btn primary block" style="margin-top:14px" (click)="save()">{{ 'common.save' | t }}</button>
    </main>
  `,
})
export class NutrientGoalPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly info = inject(NutrientInfo);
  private readonly router = inject(Router);

  readonly key = input.required<string>();

  protected readonly type = signal<GoalType>('auto');
  protected readonly perWeekday = signal(false);
  protected readonly value = signal('');
  protected readonly week = signal<string[]>(Array(7).fill(''));
  protected readonly min = signal('');
  protected readonly max = signal('');
  protected readonly error = signal('');

  private ready = false;

  protected readonly def = computed(() => this.info.meta(this.key())?.def);
  protected readonly unit = computed(() => this.info.unit(this.key()));
  protected readonly upper = computed(() => this.info.goal(this.key(), this.data.today).upper);
  protected readonly weekdays = computed(() => Array.from({ length: 7 }, (_, i) => this.i18n.date(addDays('2024-01-01', i), { weekday: 'short' })));
  protected readonly today = computed(() => this.info.value(this.data.today, this.key()));

  constructor() {
    effect(() => {
      const key = this.key();
      untracked(() => this.init(key));
    });
  }

  private init(key: string) {
    const def = this.info.meta(key)?.def;
    if (!def || this.ready) return;
    this.ready = true;
    const t = this.data.microTargets()[key];
    this.type.set(this.info.isAuto(key) ? 'auto' : t?.off ? 'none' : 'custom');
    this.fill(t ?? { perWeekday: false, value: def.target, week: Array(7).fill(def.target) }, def.min, def.max);
  }

  private fill(t: Target, dMin: number, dMax: number) {
    this.perWeekday.set(t.perWeekday);
    this.value.set(str(t.value));
    this.week.set(t.week.map(str));
    this.min.set(str(t.min ?? dMin));
    this.max.set(str(t.max ?? dMax));
  }

  protected setDay(i: number, v: string) {
    this.week.update((w) => w.map((x, k) => (k === i ? v : x)));
  }

  /** The Target the current choice would save, or null when the typed numbers are invalid. */
  private build(): Target | null {
    const def = this.def();
    if (!def) return null;
    if (this.type() === 'auto') return { perWeekday: false, value: def.target, week: Array(7).fill(def.target), ...(def.noTarget ? { off: true } : {}) };
    const old = this.data.microTargets()[this.key()];
    if (this.type() === 'none') return { ...(old ?? { perWeekday: false, value: def.target, week: Array(7).fill(def.target) }), off: true };
    const value = parseNum(this.value());
    const week = this.week().map((w) => parseNum(w));
    const min = parseNum(this.min());
    const max = parseNum(this.max());
    const minVal = this.upper() ? 0 : 1e-9;
    if (value === null || value < minVal || (this.perWeekday() && week.some((w) => w === null || w < minVal))) return null;
    if (min === null || max === null || min < 0 || max < min) return null;
    return {
      perWeekday: this.perWeekday(),
      value,
      week: this.perWeekday() ? (week as number[]) : Array(7).fill(value),
      min,
      max,
    };
  }

  /** What the preview card shows: the draft when valid, else the saved goal. */
  protected readonly preview = computed(() => {
    const t = this.build();
    if (t) return this.info.goalFrom(this.key(), t, this.data.today);
    return this.info.goal(this.key(), this.data.today);
  });

  protected readonly targetText = computed(() => {
    const g = this.preview();
    if (g.off || g.target === null) return this.i18n.t('dash.none');
    const v = `${this.info.fmt(g.target, this.key())} ${this.unit()}`;
    return g.upper ? `${this.i18n.t('dash.max')} ${v}` : v;
  });

  protected readonly rangeText = computed(() => {
    const g = this.preview();
    if (g.off || g.min === null || g.max === null) return '';
    return `${this.info.fmt(g.min, this.key())} – ${this.info.fmt(g.max, this.key())} ${this.unit()}`;
  });

  protected save() {
    const t = this.build();
    if (!t) {
      this.error.set('dash.goalError');
      return;
    }
    this.data.microTargets.update((all) => ({ ...all, [this.key()]: t }));
    if (history.length > 1) history.back();
    else this.router.navigate(['/nutrient', this.key()]);
  }
}
