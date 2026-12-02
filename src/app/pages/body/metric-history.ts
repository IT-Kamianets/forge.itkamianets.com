import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataService } from '../../core/data.service';
import { BfMethodSwitch } from '../../shared/bf-method';
import { I18n, TPipe } from '../../core/i18n.service';
import { Icon } from '../../shared/icon';
import { groupByMonth } from '../../shared/month-groups';
import { PageHeader } from '../../shared/page-header';
import { Timeframe, TimeframePills } from '../../shared/timeframe';
import { TrendChart, TrendSeries } from '../../shared/trend-chart';
import { BODY_STYLES, METRIC_COLOR, rangeText, signed, windowStart } from './body-shared';
import { BF_KEY, labelOf, seriesOf } from './measure-defs';

/** Route id of the main body fat (by the chosen method); `bf` is the visual one, every other id a measurement. */
export const FAT_ID = 'fat';

const PAGE = 60;
const OPTIONS: Timeframe[] = [30, 90, 180, 365, 'all'];

/**
 * One body metric (a measurement or body fat) over any period up to the whole history:
 * line chart with pinch/pan/scrub, change, lowest and highest, and every entry.
 */
@Component({
  selector: 'app-metric-history',
  imports: [TPipe, PageHeader, TimeframePills, TrendChart, RouterLink, Icon, BfMethodSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <app-page-header [title]="title()" [back]="true" />
      @if (isFat()) {
        <app-bf-method style="margin-bottom:12px" />
      }
      <app-timeframe [value]="tf()" (valueChange)="setTf($event)" [options]="options" />

      <section class="card" style="margin-top:12px">
        <div class="stats">
          <div>
            <div class="label mkl">{{ 'bd.mh.now' | t }}</div>
            <div class="big">{{ last() ? i18n.num(last()!.v, 1) : '—' }}<span class="value"><span class="unit"> {{ unit() }}</span></span></div>
          </div>
          <div class="r">
            <div class="label">{{ 'bd.change' | t }}</div>
            <div class="value num">{{ change() === null ? '—' : signed(change()!, 1) }}<span class="unit"> {{ unit() }}</span></div>
          </div>
        </div>
        <div class="muted small range">{{ range() }}</div>
        <div style="margin-top:12px">
          <app-trend-chart [series]="series()" [window]="tf()" [unit]="unit()" [digits]="1" [height]="210" [ariaLabel]="title()" />
        </div>
        @if (!isFat()) {
          <p class="chart-hint">{{ (isBf() ? 'hint.bfVisual' : 'hint.measure') | t }}</p>
        }
        <div class="m2">
          <div><span class="label">{{ 'bd.mh.lowest' | t }}</span><b class="num">{{ lowest() === null ? '—' : i18n.num(lowest()!, 1) + ' ' + unit() }}</b></div>
          <div><span class="label">{{ 'bd.mh.highest' | t }}</span><b class="num">{{ highest() === null ? '—' : i18n.num(highest()!, 1) + ' ' + unit() }}</b></div>
        </div>
      </section>

      <section class="sec">
        <h2 class="sec-title">{{ 'bd.mh.entries' | t }}</h2>
        @for (g of groups(); track g.key) {
          <div class="month">{{ g.label }}</div>
          <div class="card hist">
            @for (r of g.items; track r.date) {
              @if (linked()) {
                <a class="hrow" [routerLink]="['/body/all', r.date]">
                  <span class="d">{{ i18n.date(r.date, { weekday: 'short', day: 'numeric', month: 'short' }) }}</span>
                  <span class="v">
                    {{ i18n.num(r.v, 1) }} {{ unit() }}
                    @if (r.delta !== null) {
                      <span class="muted small" style="font-weight:500"> · {{ signed(r.delta, 1) }}</span>
                    }
                  </span>
                  <app-icon name="right" [size]="14" />
                </a>
              } @else {
                <div class="hrow">
                  <span class="d">{{ i18n.date(r.date, { weekday: 'short', day: 'numeric', month: 'short' }) }}</span>
                  <span class="v">
                    {{ i18n.num(r.v, 1) }} {{ unit() }}
                    @if (r.delta !== null) {
                      <span class="muted small" style="font-weight:500"> · {{ signed(r.delta, 1) }}</span>
                    }
                  </span>
                </div>
              }
            }
          </div>
        } @empty {
          <div class="empty-note">
            @if (all().length === 0 && emptyHint()) {
              <b>{{ 'bd.noData' | t }}</b>
              <p class="muted small" style="margin:4px 0 0">{{ emptyHint() | t }}</p>
            } @else {
              <b>{{ 'bd.mh.empty' | t }}</b>
            }
          </div>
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
    a.hrow { text-decoration: none; min-height: 48px; }
    a.hrow .v { margin-left: auto; }
    .m2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line); }
    .m2 > div { display: flex; flex-direction: column; gap: 2px; }
    .m2 b { font-size: 17px; }
  `,
  ],
})
export class MetricHistoryPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly options = OPTIONS;

  /** Route parameter: a measurement id (`waist`, `armL`), `fat` (main body fat) or `bf` (visual body fat). */
  readonly id = input.required<string>();

  protected readonly tf = signal<Timeframe>('all');
  protected readonly shown = signal(PAGE);
  protected setTf(t: Timeframe) {
    this.tf.set(t);
    this.shown.set(PAGE);
  }

  protected readonly isFat = computed(() => this.id() === FAT_ID);
  protected readonly isBf = computed(() => this.id() === BF_KEY);
  protected readonly color = computed(() => (this.isFat() || this.isBf() ? METRIC_COLOR.bodyfat : METRIC_COLOR.measure));
  protected readonly unit = computed(() => (this.isFat() || this.isBf() ? '%' : this.i18n.t('unit.cm')));
  protected readonly title = computed(() => {
    this.i18n.lang();
    return this.isFat() ? this.i18n.t('body.bf') : this.isBf() ? this.i18n.t('bd.bfv.title') : labelOf(this.i18n, this.id());
  });
  /** Rows open the measurement day, except the weigh-in values of the manual method. */
  protected readonly linked = computed(() => !(this.isFat() && this.data.bfMethod() === 'manual'));
  /** How to get a value when there is none yet. */
  protected readonly emptyHint = computed(() =>
    this.isBf()
      ? 'bd.bfv.emptyHint'
      : !this.isFat()
        ? ''
        : this.data.bfMethod() === 'manual'
          ? 'bd.bf.emptyManual'
          : this.data.profile().sex === 'male'
            ? 'bd.bf.emptyNavyM'
            : 'bd.bf.emptyNavyF',
  );

  protected readonly all = computed(() =>
    this.isFat() ? this.data.bfSeries() : this.isBf() ? this.data.bfVisualSeries() : seriesOf(this.data.measurements(), this.id()),
  );
  private readonly start = computed(() => windowStart(this.data.today, this.tf(), this.all()[0]?.date ?? this.data.today));
  private readonly inWin = computed(() => this.all().filter((p) => p.date >= this.start()));

  protected readonly last = computed(() => this.all().at(-1));
  protected readonly change = computed(() => {
    const w = this.inWin();
    return w.length > 1 ? w[w.length - 1].v - w[0].v : null;
  });
  protected readonly lowest = computed(() => (this.inWin().length ? Math.min(...this.inWin().map((p) => p.v)) : null));
  protected readonly highest = computed(() => (this.inWin().length ? Math.max(...this.inWin().map((p) => p.v)) : null));
  protected readonly range = computed(() => {
    const w = this.inWin();
    return w.length ? rangeText(this.i18n, w[0].date, w[w.length - 1].date) : this.i18n.t('bd.noData');
  });

  protected readonly series = computed<TrendSeries[]>(() => {
    const pts = this.all().map((p) => ({ date: p.date, value: p.v }));
    return [{ name: this.title(), color: this.color(), points: pts }, { name: this.title(), color: this.color(), dots: true, points: pts }];
  });

  protected signed(v: number, d: number) {
    return signed(this.i18n, v, d);
  }

  private readonly rows = computed(() => {
    const all = this.all();
    return this.inWin()
      .map((p) => {
        const i = all.findIndex((x) => x.date === p.date);
        return { date: p.date, v: p.v, delta: i > 0 ? p.v - all[i - 1].v : null };
      })
      .reverse();
  });
  protected readonly more = computed(() => this.rows().length > this.shown());
  protected readonly groups = computed(() => groupByMonth(this.rows().slice(0, this.shown()), (r) => r.date, this.i18n));
}
