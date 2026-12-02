import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DataService, addDays, daysBetween } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Icon } from '../../shared/icon';
import { PageHeader } from '../../shared/page-header';
import { Timeframe, TimeframePills } from '../../shared/timeframe';
import { TrendChart, TrendSeries } from '../../shared/trend-chart';
import { WeightSheet } from './weight-sheet';
import { BODY_STYLES, ChangeRow, ChangeRows, METRIC_COLOR, rangeText, signed, tint, windowStart } from './body-shared';

const DAYS = [3, 7, 14, 30, 90];

/** Weight trend: our trend line with the weigh-ins faint behind it, changes and analysis. Weigh-ins have their own page (/weight/scale). */
@Component({
  selector: 'app-weight-trend',
  imports: [TPipe, PageHeader, TimeframePills, TrendChart, ChangeRows, Icon, WeightSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <app-page-header [title]="'bd.wt.current' | t" [back]="true">
        <button class="icon-btn raised" (click)="open(data.today)" [attr.aria-label]="'bd.sc.add' | t"><app-icon name="plus" [size]="18" /></button>
      </app-page-header>
      <app-timeframe [(value)]="tf" />

      <section class="card" style="margin-top:12px">
        <div class="stats">
          <div>
            <div class="label">{{ 'bd.wt.current' | t }}</div>
            <div class="big">{{ i18n.num(data.trendKg(), 1) }}<span class="value"><span class="unit"> {{ 'unit.kg' | t }}</span></span></div>
          </div>
          <div class="r">
            <div class="label">{{ 'bd.change' | t }}</div>
            <div class="value num">{{ change() === null ? '—' : signed(change()!, 1) }}<span class="unit"> {{ 'unit.kg' | t }}</span></div>
          </div>
        </div>
        <div class="muted small range">{{ range() }}</div>
        <div style="margin-top:12px">
          <app-trend-chart [series]="trendSeries()" [window]="tf()" unit="kg" [digits]="1" [height]="210" [ariaLabel]="'bd.wt.current' | t" />
        </div>
        <p class="chart-hint">{{ 'hint.trend' | t }}</p>
      </section>

      <section class="sec">
        <h2 class="sec-title">{{ 'bd.wt.changes' | t }}</h2>
        <app-change-rows [rows]="rows()" [color]="C.weight" />
      </section>

      <section class="sec">
        <h2 class="sec-title">{{ 'bd.analysis' | t }}</h2>
        <div class="card rows">
          <div class="hrow">
            <span class="d">{{ 'bd.wt.week' | t }}</span>
            <span class="v">{{ weekly() === null ? '—' : signed(weekly()!, 2) + ' ' + ('unit.kg' | t) }}</span>
          </div>
          <div class="hrow">
            <span class="d">{{ 'bd.wt.periodRate' | t }}</span>
            <span class="v">{{ periodRate() === null ? '—' : signed(periodRate()!, 2) + ' ' + ('unit.kgWeek' | t) }}</span>
          </div>
          <div class="hrow">
            <span class="d">{{ 'bd.wt.energy' | t }}</span>
            <span class="v">{{ energy() === null ? '—' : signedInt(energy()!) + ' ' + ('bd.kcalDay' | t) }}</span>
          </div>
          <div class="hrow">
            <span class="d">{{ 'bd.wt.forecast' | t }}</span>
            <span class="v">{{ forecast() === null ? '—' : i18n.num(forecast()!, 1) + ' ' + ('unit.kg' | t) }}</span>
          </div>
        </div>
        <p class="muted small" style="margin:8px 2px 0">{{ 'bd.wt.analysisHint' | t }}</p>
      </section>

    </main>

    @if (sheet(); as d) {
      <app-weight-sheet [initialDate]="d" (closed)="sheet.set(null)" />
    }
  `,
  styles: BODY_STYLES,
})
export class WeightTrendPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly C = METRIC_COLOR;
  /** `?add=1` opens the weigh-in sheet; `t` is a cache buster. */
  readonly add = input<string>();
  readonly t = input<string>();

  protected readonly tf = signal<Timeframe>(30);
  protected readonly sheet = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.t();
      if (this.add()) untracked(() => this.sheet.set(this.data.today));
    });
  }

  protected open(date: string) {
    this.sheet.set(date);
  }

  protected signed(v: number, d: number) {
    return signed(this.i18n, v, d);
  }
  protected signedInt(v: number) {
    return signed(this.i18n, v, 0);
  }

  private readonly first = computed(() => {
    const a = this.data.trend()[0]?.date;
    const b = this.data.weighIns()[0]?.date;
    return [a, b].filter((x): x is string => !!x).sort()[0] ?? this.data.today;
  });
  private readonly start = computed(() => windowStart(this.data.today, this.tf(), this.first()));

  /** Trend kg on a day, or the last known one before it; null before the first point. */
  private trendOn(date: string): number | null {
    const tr = this.data.trend();
    let out: number | null = null;
    for (const p of tr) {
      if (p.date > date) break;
      out = p.kg;
    }
    return out;
  }

  protected readonly change = computed(() => {
    const tr = this.data.trend().filter((p) => p.date >= this.start());
    return tr.length ? tr[tr.length - 1].kg - tr[0].kg : null;
  });

  protected readonly range = computed(() => {
    const tr = this.data.trend().filter((p) => p.date >= this.start());
    if (!tr.length) return this.i18n.t('bd.noData');
    return rangeText(this.i18n, tr[0].date, tr[tr.length - 1].date);
  });

  /** The trend line, with the weigh-ins in the same colour, faint, behind it. */
  protected readonly trendSeries = computed<TrendSeries[]>(() => {
    this.i18n.lang();
    return [
      {
        name: this.i18n.t('bd.scaleDots'),
        color: tint(METRIC_COLOR.weight, 35),
        dots: true,
        points: this.data.weighIns().map((w) => ({ date: w.date, value: w.kg })),
      },
      { name: this.i18n.t('bd.trendLine'), color: METRIC_COLOR.weight, points: this.data.trend().map((p) => ({ date: p.date, value: p.kg })) },
    ];
  });

  /** Trend change over the last n days; null when the history is shorter. */
  private changeOver(n: number): number | null {
    const now = this.data.trend().at(-1);
    const then = this.trendOn(addDays(this.data.today, -n));
    return now && then !== null ? now.kg - then : null;
  }

  protected readonly rows = computed<ChangeRow[]>(() => {
    this.i18n.lang();
    const tr = this.data.trend();
    const rows: ChangeRow[] = DAYS.map((n) => {
      const v = this.changeOver(n);
      const from = addDays(this.data.today, -n);
      return {
        days: n,
        value: v,
        eps: 0.05,
        text: v === null ? '—' : `${signed(this.i18n, v, 1)} ${this.i18n.t('unit.kg')}`,
        spark: tr.filter((p) => p.date >= from).map((p) => p.kg),
      };
    });
    // the whole history, once it is longer than a fortnight
    if (tr.length > 14) {
      const v = tr[tr.length - 1].kg - tr[0].kg;
      rows.push({
        days: daysBetween(tr[0].date, tr[tr.length - 1].date),
        label: this.i18n.t('dash.allTime'),
        value: v,
        eps: 0.05,
        text: `${signed(this.i18n, v, 1)} ${this.i18n.t('unit.kg')}`,
        spark: tr.map((p) => p.kg),
      });
    }
    return rows;
  });

  protected readonly weekly = computed(() => this.changeOver(7));
  /** Average change per week over the chosen period (needs at least a week of trend). */
  protected readonly periodRate = computed(() => {
    const tr = this.data.trend().filter((p) => p.date >= this.start());
    const d = tr.length ? daysBetween(tr[0].date, tr[tr.length - 1].date) : 0;
    return d >= 7 ? ((tr[tr.length - 1].kg - tr[0].kg) / d) * 7 : null;
  });
  /** Weekly change × 7700 / 7 = kcal per day. */
  protected readonly energy = computed(() => (this.weekly() === null ? null : (this.weekly()! * 7700) / 7));
  protected readonly forecast = computed(() => (this.weekly() === null ? null : this.data.trendKg() + (this.weekly()! / 7) * 30));
}
