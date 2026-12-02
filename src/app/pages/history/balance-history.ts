import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { METRIC_COLOR } from '../../core/colors';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { HBar, HistoryBars } from '../../shared/history-bars';
import { bucketsOf, grainFor, mean, periodRange } from '../../shared/period';
import { Timeframe, TimeframePills } from '../../shared/timeframe';
import { axisLabels, balanceRows, bucketTitle } from './history-data';

const PAGE = 30;

/**
 * Energy balance over any period: what was eaten (bars) against our expenditure estimate or the calorie targets (line).
 * Daily bars up to ~3 months, weekly averages up to a year, monthly averages beyond. Only finished days with food count.
 */
@Component({
  selector: 'app-balance-history',
  imports: [TPipe, TimeframePills, HistoryBars],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-timeframe [value]="tfNow()" (valueChange)="setTf($event)" />

    <section class="card main">
      <div class="label mk">{{ 'dash.avgBalance' | t }}</div>
      <div class="big num">{{ stats().bal === null ? '—' : signed(stats().bal!) }}<span class="unit"> {{ 'unit.kcal' | t }}</span></div>
      <div class="muted small range">{{ rangeText() }} · {{ 'hist.daysLogged' | t: { n: stats().days, total: stats().total } }}</div>

      <div class="sel small" aria-live="polite">
        @if (selRow(); as r) {
          <b>{{ title(r.i) }}</b>
          @if (r.intake !== null) {
            <span class="num">{{ i18n.num(r.intake) }} {{ 'unit.kcal' | t }}</span>
            @if (r.bal !== null) {
              <span class="num muted">{{ 'dash.balance' | t }} {{ signed(r.bal) }}</span>
            }
            @if (grain() !== 'day') {
              <span class="muted">{{ 'hist.nDays' | t: { n: r.days.length } }}</span>
            }
          } @else {
            <span class="muted">{{ 'hist.noFood' | t }}</span>
          }
        } @else {
          <span class="muted">{{ 'hist.tapBar' | t }} · {{ ('hist.grain.' + grain()) | t }}</span>
        }
      </div>

      <app-history-bars
        [bars]="bars()"
        [line]="line()"
        [lineColor]="compare() === 'exp' ? M.expenditure : 'var(--ink-2)'"
        [dashed]="compare() === 'target'"
        [color]="M.intake"
        [height]="height()"
        [labels]="labels()"
        [(selected)]="selected"
        [ariaLabel]="'hist.balance.title' | t"
      />

      <div class="legend small">
        <span><i class="dot" [style.background]="M.intake"></i>{{ 'hist.eaten' | t }}</span>
        <span>
          @if (compare() === 'exp') {
            <i class="ln" [style.background]="M.expenditure"></i>{{ 'dash.expenditure' | t }}
          } @else {
            <i class="dash"></i>{{ 'dash.target' | t }}
          }
        </span>
      </div>
      <p class="chart-hint">{{ 'hint.balance' | t }}</p>

      <div class="seg mini" style="margin-top:12px">
        <button [class.on]="compare() === 'exp'" (click)="compare.set('exp')">{{ 'dash.expenditure' | t }}</button>
        <button [class.on]="compare() === 'target'" (click)="compare.set('target')">{{ 'dash.targets' | t }}</button>
      </div>

      <div class="m3">
        <div>
          <span class="label mk">{{ 'hist.avgEaten' | t }}</span>
          <span><b class="num">{{ stats().intake === null ? '—' : i18n.num(stats().intake!) }}</b><span class="muted small"> {{ 'unit.kcal' | t }}</span></span>
        </div>
        <div>
          <span class="label mk">{{ (compare() === 'exp' ? 'dash.avgExpenditure' : 'dash.avgTarget') | t }}</span>
          <span><b class="num">{{ stats().ref === null ? '—' : i18n.num(stats().ref!) }}</b><span class="muted small"> {{ 'unit.kcal' | t }}</span></span>
        </div>
      </div>
    </section>

    <h2 class="sec-title">{{ 'hist.byPeriod.' + grain() | t }}</h2>
    <div class="card list">
      @for (r of tableRows(); track r.i) {
        <div class="trow">
          <span class="d">{{ title(r.i) }}</span>
          <span class="v num">{{ r.bal === null ? '—' : signed(r.bal) }} <span class="muted small">{{ 'unit.kcal' | t }}</span></span>
          <span class="p muted small num">{{ 'hist.eaten' | t }} {{ i18n.num(r.intake!) }}@if (r.ref !== null) { · {{ (compare() === 'exp' ? 'dash.expenditure' : 'dash.target') | t }} {{ i18n.num(r.ref) }} }</span>
        </div>
      } @empty {
        <p class="muted small" style="margin:10px 0">{{ 'dash.noBalance' | t }}</p>
      }
    </div>
    @if (moreRows()) {
      <button class="btn block" style="margin-top:10px" (click)="shown.set(shown() + 30)">{{ 'dash.showMore' | t }}</button>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    app-timeframe {
      margin-bottom: 12px;
    }
    .range {
      margin-top: 2px;
    }
    .big {
      font-family: var(--display);
      font-stretch: 112%;
      font-size: 28px;
      font-weight: 750;
      line-height: 1.1;
    }
    .unit {
      font-size: 13px;
      font-weight: 500;
      color: var(--ink-3);
    }
    .sel {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 10px;
      align-items: baseline;
      min-height: 40px;
      margin: 10px 0 8px;
      align-content: center;
    }
    .mk {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 14px;
      margin-top: 10px;
      color: var(--ink-2);
      span {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .ln {
        display: inline-block;
        width: 16px;
        height: 2px;
      }
      .dash {
        display: inline-block;
        width: 16px;
        border-top: 1.5px dashed var(--ink-2);
      }
    }
    .dot.target {
      width: 12px;
      height: 0;
      border-radius: 0;
      border-top: 2px dashed var(--ink-2);
    }
    .m3 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-top: 14px;
      padding-top: 12px;
      border-top: 1px solid var(--line);
      > div {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      b {
        font-size: 17px;
      }
    }
    .sec-title {
      margin: 22px 0 8px 2px;
      font-size: 17px;
      font-weight: 750;
      font-family: var(--display);
      font-stretch: 118%;
    }
    .list {
      padding: 2px 14px;
    }
    .trow {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 0 10px;
      padding: 10px 0;
      border-bottom: 1px solid var(--line);
      &:last-child {
        border-bottom: 0;
      }
      .d {
        color: var(--ink-2);
        font-size: 14px;
      }
      .v {
        font-weight: 650;
        text-align: right;
      }
      .p {
        grid-column: 1 / -1;
      }
    }
  `,
})
export class BalanceHistory {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly M = METRIC_COLOR;

  readonly initial = input<Timeframe>(30);
  readonly height = input(150);

  protected readonly tf = signal<Timeframe | null>(null);
  protected readonly compare = signal<'exp' | 'target'>('exp');
  protected readonly selected = signal<number | null>(null);
  protected readonly shown = signal(PAGE);

  protected readonly tfNow = computed<Timeframe>(() => this.tf() ?? this.initial());
  protected setTf(t: Timeframe) {
    this.tf.set(t);
    this.selected.set(null);
    this.shown.set(PAGE);
  }

  private readonly range = computed(() => periodRange(this.tfNow(), this.data.today, this.data.firstDataDate()));
  protected readonly grain = computed(() => grainFor(this.range().n));
  private readonly buckets = computed(() => bucketsOf(this.range().from, this.range().to, this.grain()));
  private readonly rows = computed(() => balanceRows(this.data, this.buckets(), this.compare()).map((r, i) => ({ ...r, i })));

  /** Period means over days, not over bars. */
  protected readonly stats = computed(() => {
    const exp = new Map(this.data.expenditure().map((e) => [e.date, e.kcal]));
    const mode = this.compare();
    const days = this.rows().flatMap((r) => r.days);
    const ref = (d: string) => (mode === 'exp' ? (exp.get(d) ?? null) : this.data.targets(d).kcal);
    const both = days.filter((d) => ref(d) !== null);
    return {
      days: days.length,
      total: this.range().n - 1,
      intake: mean(days.map((d) => this.data.dayTotals(d).kcal)),
      ref: mean(both.map((d) => ref(d)!)),
      bal: mean(both.map((d) => this.data.dayTotals(d).kcal - ref(d)!)),
    };
  });

  protected readonly rangeText = computed(() => {
    if (this.tfNow() === 'all') return this.i18n.t('dash.allTime');
    const { from, to, n } = this.range();
    const o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: n > 300 ? 'numeric' : undefined };
    return `${this.i18n.date(from, o)} – ${this.i18n.date(to, o)}`.replace(/ р\./g, '');
  });

  private readonly max = computed(() => {
    let m = 1;
    for (const r of this.rows()) m = Math.max(m, r.intake ?? 0, r.ref ?? 0);
    return m * 1.1;
  });

  protected readonly bars = computed<HBar[]>(() => this.rows().map((r) => (r.intake === null ? { h: 0 } : { h: Math.max(0.02, r.intake / this.max()) })));
  protected readonly line = computed(() => this.rows().map((r) => (r.ref === null ? null : r.ref / this.max())));
  protected readonly labels = computed(() => (this.i18n.lang(), axisLabels(this.i18n, this.buckets(), this.grain())));
  protected readonly selRow = computed(() => {
    const i = this.selected();
    return i === null ? null : (this.rows()[i] ?? null);
  });

  protected title(i: number): string {
    return bucketTitle(this.i18n, this.buckets()[i], this.grain());
  }

  protected signed(v: number): string {
    return (v > 0.5 ? '+' : v < -0.5 ? '−' : '') + this.i18n.num(Math.abs(v));
  }

  private readonly all = computed(() => [...this.rows()].filter((r) => r.intake !== null).reverse());
  protected readonly tableRows = computed(() => this.all().slice(0, this.shown()));
  protected readonly moreRows = computed(() => this.all().length > this.shown());
}
