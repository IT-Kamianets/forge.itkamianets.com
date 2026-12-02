import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataService, addDays, daysBetween } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Icon } from '../../shared/icon';
import { groupByMonth } from '../../shared/month-groups';
import { PageHeader } from '../../shared/page-header';
import { Timeframe, TimeframePills } from '../../shared/timeframe';
import { TrendChart, TrendSeries } from '../../shared/trend-chart';
import { BODY_STYLES, ChangeRow, ChangeRows, METRIC_COLOR, mean, signed, tint, windowStart } from './body-shared';

const DAYS = [3, 7, 14, 30, 90];
const PAGE = 60;

/** Expenditure (§15): our per-day estimate against what was eaten. */
@Component({
  selector: 'app-expenditure',
  imports: [TPipe, PageHeader, TimeframePills, TrendChart, ChangeRows, Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <app-page-header [title]="'bd.ex.title' | t" [back]="true" />
      <app-timeframe [value]="tf()" (valueChange)="tf.set($event); shown.set(60)" />

      <section class="card" style="margin-top:12px">
        <div class="label mkl">{{ 'bd.ex.current' | t }}</div>
        <div class="big">{{ i18n.num(data.tdee()) }}<span class="value"><span class="unit"> {{ 'unit.kcalDay' | t }}</span></span></div>
        <div class="muted small range">{{ asOf() }}</div>
        <div style="margin-top:12px">
          <app-trend-chart [series]="series()" [window]="tf()" unit="kcal" [digits]="0" [height]="210" [ariaLabel]="'bd.ex.title' | t" />
        </div>
        <div class="legend small muted">
          <span><i [style.background]="C.expenditure"></i>{{ 'bd.ex.line' | t }}</span>
          <span><i class="d" [style.background]="C.intake"></i>{{ 'bd.ex.intake' | t }}</span>
        </div>
        <p class="chart-hint">{{ 'hint.expenditure' | t }}</p>
        <div class="divider"></div>
        <p class="muted small" style="margin:0 0 4px">{{ 'bd.ex.periodHint' | t }}</p>
        <div class="hrow flat">
          <span class="d">{{ 'bd.ex.periodAvg' | t }}</span>
          <span class="v">{{ avgExp() === null ? '—' : i18n.num(avgExp()!) + ' ' + ('unit.kcal' | t) }}</span>
        </div>
        <div class="hrow flat">
          <span class="d">{{ 'bd.ex.periodIntake' | t }}</span>
          <span class="v">{{ avgIn() === null ? '—' : i18n.num(avgIn()!) + ' ' + ('unit.kcal' | t) }}</span>
        </div>
        <div class="hrow flat">
          <span class="d">{{ 'bd.ex.diff' | t }}</span>
          <span class="v">{{ diff() === null ? '—' : signed(diff()!) + ' ' + ('unit.kcal' | t) }}</span>
        </div>
      </section>

      <section class="sec">
        <h2 class="sec-title">{{ 'bd.ex.changes' | t }}</h2>
        <app-change-rows [rows]="rows()" [color]="C.intake" />
        <p class="muted small" style="margin:8px 2px 0">{{ 'bd.ex.changesHint' | t }}</p>
      </section>

      <div class="card rows" style="margin-top:20px">
        <a class="link-row" routerLink="/data">
          <span><span class="ic" [style.background]="tint(C.intake)" [style.color]="C.intake"><app-icon name="note" [size]="17" /></span>{{ 'bd.ex.dataMgr' | t }}</span><app-icon name="right" [size]="16" />
        </a>
        <a class="link-row" routerLink="/weight">
          <span><span class="ic" [style.background]="tint(C.weight)" [style.color]="C.weight"><app-icon name="scale" [size]="17" /></span>{{ 'bd.wt.title' | t }}</span><app-icon name="right" [size]="16" />
        </a>
      </div>

      <section class="sec">
        <h2 class="sec-title">{{ 'bd.history' | t }}</h2>
        @for (g of groups(); track g.key) {
          <div class="month">{{ g.label }}</div>
          <div class="card hist">
            @for (r of g.items; track r.date) {
              <div class="hrow">
                <span class="d">{{ i18n.date(r.date, { weekday: 'short', day: 'numeric', month: 'short' }) }}</span>
                <span class="v">{{ i18n.num(r.kcal) }} {{ 'unit.kcal' | t }}</span>
              </div>
            }
          </div>
        } @empty {
          <p class="muted small empty-note">{{ 'bd.noHistory' | t }}</p>
        }
        @if (more()) {
          <button class="btn block" style="margin-top:10px" (click)="shown.set(shown() + 60)">{{ 'dash.showMore' | t }}</button>
        }
      </section>
    </main>
  `,
  styles: [
    BODY_STYLES,
    `
    .hrow.flat { padding: 9px 0; }
    .hrow.flat .v { white-space: nowrap; }
    .link-row { min-height: 48px; }
    .divider { height: 1px; background: var(--line); margin: 12px 0 4px; }
  `,
  ],
})
export class ExpenditurePage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly tf = signal<Timeframe>(7);
  protected readonly C = METRIC_COLOR;
  protected readonly tint = tint;

  protected signed(v: number) {
    return signed(this.i18n, v, 0);
  }


  /** Per day: expenditure and the intake the engine saw (null = nothing logged / incomplete). */
  private readonly days = computed(() =>
    this.data.expenditure().filter((e) => this.data.isFinished(e.date)).map((e) => ({ date: e.date, kcal: e.kcal, intake: this.data.engineIntake(e.date)?.kcal ?? null })),
  );

  /** Today is still being eaten: every window ends yesterday. */
  private readonly last = computed(() => addDays(this.data.today, -1));
  private readonly start = computed(() => windowStart(this.last(), this.tf(), this.days()[0]?.date ?? this.last()));

  /** What the hero number is: the estimate for yesterday, or the formula before any data. */
  protected readonly asOf = computed(() => {
    this.i18n.lang();
    const y = this.last();
    return this.days().some((d) => d.date === y)
      ? this.i18n.t('bd.ex.asOf', { d: this.i18n.date(y, { day: 'numeric', month: 'long' }) })
      : this.i18n.t('bd.ex.formula');
  });

  private readonly inWin = computed(() => this.days().filter((d) => d.date >= this.start()));
  protected readonly avgExp = computed(() => mean(this.inWin().map((d) => d.kcal)));
  protected readonly avgIn = computed(() => mean(this.inWin().filter((d) => d.intake !== null).map((d) => d.intake!)));

  /** Average eaten minus average expenditure, over the logged days from `from`. */
  private balance(from: string): number | null {
    const logged = this.days().filter((d) => d.date >= from && d.intake !== null);
    const i = mean(logged.map((d) => d.intake!));
    const e = mean(logged.map((d) => d.kcal));
    return i === null || e === null ? null : i - e;
  }

  protected readonly diff = computed(() => this.balance(this.start()));

  protected readonly series = computed<TrendSeries[]>(() => {
    this.i18n.lang();
    return [
      { name: this.i18n.t('bd.ex.line'), color: METRIC_COLOR.expenditure, points: this.days().map((d) => ({ date: d.date, value: d.kcal })) },
      {
        name: this.i18n.t('bd.ex.intake'),
        color: METRIC_COLOR.intake,
        dots: true,
        points: this.days()
          .filter((d) => d.intake !== null)
          .map((d) => ({ date: d.date, value: d.intake })),
      },
    ];
  });

  protected readonly rows = computed<ChangeRow[]>(() => {
    this.i18n.lang();
    const row = (n: number, from: string, label?: string): ChangeRow => {
      const v = this.balance(from);
      return {
        days: n,
        label,
        value: v,
        eps: 25,
        text: v === null ? '—' : `${signed(this.i18n, v, 0)} ${this.i18n.t('unit.kcal')}`,
        spark: this.days()
          .filter((d) => d.date >= from && d.intake !== null)
          .map((d) => d.intake!),
      };
    };
    const rows = DAYS.map((n) => row(n, addDays(this.last(), -(n - 1))));
    // the whole history, once it is longer than the longest row
    const first = this.days()[0]?.date;
    if (first && daysBetween(first, this.last()) + 1 > DAYS[DAYS.length - 1]) rows.push(row(daysBetween(first, this.last()) + 1, first, this.i18n.t('dash.allTime')));
    return rows;
  });

  protected readonly shown = signal(PAGE);
  private readonly inPeriod = computed(() => this.days().filter((d) => d.date >= this.start()));
  protected readonly more = computed(() => this.inPeriod().length > this.shown());
  /** Newest first, a page at a time (a long period has hundreds of days). */
  protected readonly groups = computed(() => groupByMonth(this.inPeriod().slice().reverse().slice(0, this.shown()), (d) => d.date, this.i18n));
}
