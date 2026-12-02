import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { METRIC_COLOR } from '../../core/colors';
import { DataService, addDays, daysBetween } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Icon } from '../../shared/icon';
import { Sheet } from '../../shared/sheet';
import { Spark } from '../../shared/spark';
import { MeasureSheet } from '../body/full-body';
import { WeighCalendar } from '../body/weigh-calendar';
import { WeightSheet } from '../body/weight-sheet';
import { NutrientBar } from '../nutrition/nutrient-bar';
import { NutrientInfo } from '../nutrition/nutrient-info';

/** Overview section "Key numbers": trend weight, expenditure now and the calorie target in one row. */
@Component({
  selector: 'app-dash-insights',
  imports: [TPipe, RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './dash-sections.scss',
  template: `
    <section class="section">
      <div class="section-head">
        <h2>{{ 'dash.keyNumbers' | t }}</h2>
        <a class="link" routerLink="/insights">{{ 'common.seeAll' | t }}<app-icon name="right" [size]="15" /></a>
      </div>
      <div class="card nums">
        <a class="cell" routerLink="/weight">
          <span class="lab">{{ 'tile.weight' | t }}</span>
          <b>{{ hasWeight() ? i18n.num(data.trendKg(), 1) : '—' }}</b>
          <span class="unit">{{ 'unit.kg' | t }}</span>
        </a>
        <a class="cell" routerLink="/expenditure">
          <span class="lab">{{ 'tile.expenditure' | t }}</span>
          <b>{{ i18n.num(data.tdee()) }}</b>
          <span class="unit">{{ 'dash.perDay' | t }}</span>
        </a>
        <a class="cell" routerLink="/plan">
          <span class="lab">{{ 'dash.targetKcal' | t }}</span>
          <b>{{ i18n.num(data.targets(data.today).kcal) }}</b>
          <span class="unit">{{ 'dash.perDay' | t }}</span>
        </a>
      </div>
    </section>
  `,
})
export class DashInsights {
  protected readonly M = METRIC_COLOR;
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly hasWeight = computed(() => this.data.weighIns().length > 0);
}

/** Overview section "Body metrics": weight (scale + trend, add, calendar), body fat, measurements (add), progress photo. */
@Component({
  selector: 'app-dash-body',
  imports: [TPipe, RouterLink, Icon, Spark, Sheet, WeightSheet, MeasureSheet, WeighCalendar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './dash-sections.scss',
  template: `
    <section class="section">
      <div class="section-head">
        <h2>{{ 'dash.bodyMetrics' | t }}</h2>
        <a class="link" routerLink="/body">{{ 'common.seeAll' | t }}<app-icon name="right" [size]="15" /></a>
      </div>
      <a class="card wcard w-link" routerLink="/weight">
        <div class="w-top">
          <span class="t-title">{{ 'bd.wt.current' | t }}</span>
        </div>
        <div class="w-one">
          <b>{{ last() ? i18n.num(data.trendKg(), 1) : '—' }}</b> <span class="unit">{{ 'unit.kg' | t }}</span>
          <span class="sub">{{ rate() }}</span>
        </div>
        @if (miniTrend(); as m) {
          <svg class="w-chart" viewBox="0 0 300 64" preserveAspectRatio="none" aria-hidden="true">
            <path [attr.d]="m.line" fill="none" [style.stroke]="M.weight" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round" />
          </svg>
          <span class="w-legend">{{ 'dash.last30' | t }}</span>
        }
      </a>
      <div class="card wcard">
        <div class="w-top">
          <span class="t-title">{{ 'bd.sc.title' | t }}</span>
          <span class="w-acts">
            <button class="icon-btn" (click)="sheet.set('calendar')" [attr.aria-label]="'dash.weighCalendar' | t"><app-icon name="calendar" [size]="18" /></button>
            <button class="icon-btn add" [style.background]="M.scale" (click)="sheet.set('weight')" [attr.aria-label]="'dash.logWeight' | t"><app-icon name="plus" [size]="18" /></button>
          </span>
        </div>
        <a class="w-body" routerLink="/weight/scale">
          <div class="w-one">
            <b>{{ last() ? i18n.num(last()!.kg, 1) : '—' }}</b> <span class="unit">{{ 'unit.kg' | t }}</span>
            <span class="sub">{{ last() ? lastWhen() : ('dash.stepOnScale' | t) }}</span>
          </div>
          @if (miniScale(); as m) {
            <svg class="w-chart" viewBox="0 0 300 64" preserveAspectRatio="none" aria-hidden="true">
              <path [attr.d]="m.line" fill="none" [style.stroke]="M.scale" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linejoin="round" opacity="0.5" />
              @for (p of m.dots; track $index) {
                <circle [attr.cx]="p.x" [attr.cy]="p.y" r="3" [style.fill]="M.scale" />
              }
            </svg>
            <span class="w-legend">{{ 'dash.last30' | t }}</span>
          }
        </a>
      </div>
      <div class="grid">
        <a class="tile card" routerLink="/body/metric/fat">
          <span class="t-title">{{ 'body.bf' | t }}</span>
          <span class="t-sub">{{ (data.bfMethod() === 'manual' ? 'bd.bf.subManual' : 'bd.bf.subNavy') | t }}</span>
          @if (bf().value !== null) {
            @if (bf().spark.length > 1) {
              <app-spark [values]="bf().spark" [color]="M.bodyfat" />
            }
            <span class="t-val"><b>{{ i18n.num(bf().value!, 1) }}</b> %</span>
          } @else {
            <span class="t-empty"><app-icon name="person" [size]="24" />{{ 'dash.addBf' | t }}</span>
          }
        </a>

        <a class="tile card" routerLink="/body">
          <span class="t-title">{{ 'section.measurements' | t }}</span>
          <button class="icon-btn tile-add" [style.background]="M.measure" (click)="$event.preventDefault(); $event.stopPropagation(); sheet.set('measure')" [attr.aria-label]="'dash.logMeasure' | t"><app-icon name="plus" [size]="16" /></button>
          @if (measure(); as m) {
            <span class="t-sub">{{ m.date }}</span>
            <div class="m-list">
              @for (r of m.rows; track r.k) {
                <div><span class="k">{{ r.k }}</span><span class="num">{{ i18n.num(r.v, 1) }} {{ 'unit.cm' | t }}</span></div>
              }
              @if (m.more > 0) {
                <span class="muted">{{ 'dash.more' | t: { n: m.more } }}</span>
              }
            </div>
          } @else {
            <span class="t-empty"><app-icon name="edit" [size]="24" />{{ 'dash.addMeasure' | t }}</span>
          }
        </a>
        <a class="tile card photo-tile wide" routerLink="/photos">
          @if (photo()?.url) {
            <img [src]="photo()!.url" alt="" />
          }
          <span class="t-title">{{ 'dash.photo' | t }}</span>
          @if (photo(); as p) {
            <span class="t-sub">{{ i18n.date(p.date) }}</span>
            <span class="t-val">{{ 'tile.photosHint' | t: { n: data.photos().length } }}</span>
          } @else {
            <span class="t-empty"><app-icon name="camera" [size]="24" />{{ 'dash.addPhoto' | t }}</span>
          }
        </a>

      </div>
    </section>
    @if (sheet() === 'weight') {
      <app-weight-sheet (closed)="sheet.set(null)" />
    }
    @if (sheet() === 'measure') {
      <app-measure-sheet (closed)="sheet.set(null)" />
    }
    @if (sheet() === 'calendar') {
      <app-sheet [title]="'dash.weighCalendar' | t" (closed)="sheet.set(null)">
        <app-weigh-calendar />
      </app-sheet>
    }
  `,
})
export class DashBody {
  protected readonly M = METRIC_COLOR;
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly sheet = signal<'weight' | 'measure' | 'calendar' | null>(null);

  protected readonly last = computed(() => this.data.weighIns().at(-1));
  protected readonly lastWhen = computed(() => {
    const w = this.last();
    if (!w) return '';
    const days = daysBetween(w.date, this.data.today);
    if (days === 0) return this.i18n.t('pick.today');
    if (days === 1) return this.i18n.t('pick.yesterday');
    return this.i18n.date(w.date);
  });
  protected readonly rate = computed(() => {
    const r = this.data.weeklyRateKg();
    return this.data.trend().length < 8 ? '' : `${r > 0 ? '+' : r < 0 ? '−' : ''}${this.i18n.num(Math.abs(r), 2)} ${this.i18n.t('dash.kgPerWeek')}`;
  });

  /** Last 30 days: the trend as a line, the scale weigh-ins as dots, on one scale. */
  /** Points of the last 30 days on a 300×64 box, each chart on its own scale. */
  private plot(pts: { date: string; kg: number }[]) {
    if (pts.length < 2) return null;
    const from = addDays(this.data.today, -30);
    const lo = Math.min(...pts.map((p) => p.kg));
    const hi = Math.max(...pts.map((p) => p.kg));
    const span = hi - lo || 1;
    const xy = pts.map((p) => ({ x: (daysBetween(from, p.date) / 30) * 300, y: 6 + (1 - (p.kg - lo) / span) * 52 }));
    return { line: xy.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(''), dots: xy };
  }

  protected readonly miniTrend = computed(() => {
    const from = addDays(this.data.today, -30);
    return this.plot(this.data.trend().filter((t) => t.date >= from));
  });

  protected readonly miniScale = computed(() => {
    const from = addDays(this.data.today, -30);
    return this.plot(this.data.weighIns().filter((w) => w.date >= from));
  });

  protected readonly scale = computed(() => this.data.weighIns().slice(-7).map((w) => w.kg));

  /** Main body fat (by the chosen method): latest value and the last 7 points. */
  protected readonly bf = computed(() => {
    const list = this.data.bfSeries().map((p) => p.v);
    return { value: list.length ? list[list.length - 1] : null, spark: list.slice(-7) };
  });

  protected readonly photo = computed(() => {
    const p = [...this.data.photos()].sort((a, b) => b.date.localeCompare(a.date))[0];
    return p ? { url: this.data.photoUrls()[p.id] as string | undefined, date: p.date } : null;
  });

  protected readonly measure = computed(() => {
    const last = this.data.measurements().at(-1);
    if (!last) return null;
    const rows: { k: string; v: number }[] = [];
    for (const def of this.data.measureDefs) {
      const name = this.i18n.t('measure.' + def.key);
      if (def.sided) {
        for (const side of ['L', 'R'] as const) {
          const v = last.values[def.key + side];
          if (v !== undefined) rows.push({ k: `${name} ${this.i18n.t(side === 'L' ? 'dash.sideL' : 'dash.sideR')}`, v });
        }
      } else if (last.values[def.key] !== undefined) rows.push({ k: name, v: last.values[def.key] });
    }
    if (!rows.length) return null;
    const date =
      last.date === this.data.today
        ? this.i18n.t('pick.today')
        : last.date === addDays(this.data.today, -1)
          ? this.i18n.t('pick.yesterday')
          : this.i18n.date(last.date);
    return { date, rows: rows.slice(0, 3), more: rows.length - 3 };
  });
}

/** Overview section "Nutrients today": a calm list of the pinned nutrients (today so far) with a thin bar. */
@Component({
  selector: 'app-dash-nutrition',
  imports: [TPipe, RouterLink, Icon, NutrientBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './dash-sections.scss',
  template: `
    <section class="section">
      <div class="section-head">
        <h2>{{ 'dash.nutrToday' | t }}</h2>
        <a class="link" routerLink="/nutrients">{{ 'common.seeAll' | t }}<app-icon name="right" [size]="15" /></a>
      </div>
      @if (rows().length) {
        <div class="card nlist">
          @for (p of rows(); track p.key) {
            <a class="nrow" [routerLink]="['/nutrient', p.key]">
              <span class="n-top">
                <span class="n-name">{{ info.name(p.key) }}</span>
                <span class="n-val">{{ p.line }}<app-icon class="chev" name="right" [size]="15" /></span>
              </span>
              @if (p.goal.target !== null) {
                <app-nbar
                  [value]="p.value"
                  [target]="p.goal.target"
                  [min]="p.goal.min"
                  [max]="p.goal.max"
                  [color]="info.color(p.key)"
                  [height]="5"
                />
              }
            </a>
          }
        </div>
      } @else {
        <p class="muted small">{{ 'dash.noPinned' | t }}</p>
      }
    </section>
  `,
})
export class DashNutrition {
  protected readonly data = inject(DataService);
  protected readonly info = inject(NutrientInfo);

  /** At most four pinned nutrients, values of today so far. */
  protected readonly rows = computed(() => {
    const today = this.data.today;
    return this.data
      .pinnedNutrients()
      .filter((k) => this.info.has(k))
      .slice(0, 4)
      .map((key) => {
        const goal = this.info.goal(key, today);
        const value = this.info.value(today, key);
        return { key, goal, value, line: this.info.line(key, value, goal) };
      });
  });
}
