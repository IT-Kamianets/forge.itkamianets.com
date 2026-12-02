import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { HBar, HistoryBars } from '../../shared/history-bars';
import { bucketsOf, grainFor, periodRange } from '../../shared/period';
import { Timeframe, TimeframePills } from '../../shared/timeframe';
import { KCAL_PER_G, MACROS, axisLabels, bucketTitle, intakeRows, meanMacros, finishedLogged } from './history-data';

const PAGE = 30;

/**
 * Calories and macros over any period, from a week to the whole history: daily bars up to ~3 months,
 * weekly averages up to a year, monthly averages beyond. Tap a bar for its numbers; `table` adds the numbers of every bar.
 */
@Component({
  selector: 'app-macro-history',
  imports: [TPipe, TimeframePills, HistoryBars],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-timeframe [value]="tfNow()" (valueChange)="setTf($event)" />

    <section class="card main">
      <div class="label">{{ 'hist.avgDay' | t }}</div>
      <div class="big num">{{ stats().avg ? i18n.num(stats().avg!.kcal) : '—' }}<span class="unit"> {{ 'unit.kcal' | t }}</span></div>
      <div class="muted small range">{{ rangeText() }} · {{ 'hist.daysLogged' | t: { n: stats().days, total: stats().total } }}</div>

      <div class="sel small" aria-live="polite">
        @if (selRow(); as r) {
          <b>{{ title(r.i) }}</b>
          @if (r.avg) {
            <span class="num">{{ i18n.num(r.avg.kcal) }} {{ 'unit.kcal' | t }}</span>
            <span class="num muted">{{ macroLine(r.avg) }}</span>
            @if (grain() !== 'day') {
              <span class="muted">{{ 'hist.nDays' | t: { n: r.days.length } }}</span>
            }
          } @else if (r.partial) {
            <span class="num">{{ i18n.num(r.partial.kcal) }} {{ 'unit.kcal' | t }}</span>
            <span class="muted">{{ 'dash.partialTag' | t }}</span>
          } @else {
            <span class="muted">{{ 'hist.noFood' | t }}</span>
          }
        } @else {
          <span class="muted">{{ 'hist.tapBar' | t }} · {{ ('hist.grain.' + grain()) | t }}</span>
        }
      </div>

      <app-history-bars
        [bars]="bars()"
        [line]="targetLine()"
        lineColor="var(--ink-2)"
        [dashed]="true"
        [height]="height()"
        [labels]="labels()"
        [(selected)]="selected"
        [ariaLabel]="'hist.intake.title' | t"
      />

      <div class="legend small">
        @for (m of macros; track m) {
          <span><i class="dot" [style.background]="'var(--' + m + ')'"></i>{{ 'macro.' + m | t }}</span>
        }
        <span><i class="dash"></i>{{ 'dash.target' | t }}</span>
      </div>
      <p class="chart-hint">{{ 'hint.intake' | t }}</p>

      <div class="m3">
        @for (m of macros; track m) {
          <div>
            <span class="label mk">{{ 'macro.' + m | t }}</span>
            <span><b class="num">{{ stats().avg ? i18n.num(stats().avg![m]) : '—' }}</b><span class="muted small"> {{ 'unit.g' | t }}</span></span>
          </div>
        }
      </div>
    </section>

    @if (table()) {
      <h2 class="sec-title">{{ 'hist.byPeriod.' + grain() | t }}</h2>
      <div class="card list">
        @for (r of tableRows(); track r.i) {
          <div class="trow">
            <span class="d">{{ title(r.i) }}</span>
            <span class="v num">{{ r.avg ? i18n.num(r.avg.kcal) + ' ' : '— ' }}<span class="muted small">{{ 'unit.kcal' | t }}</span></span>
            <span class="p muted small num">{{ r.avg ? macroLine(r.avg) : '' }}</span>
          </div>
        } @empty {
          <p class="muted small" style="margin:10px 0">{{ 'hist.noFood' | t }}</p>
        }
      </div>
      @if (moreRows()) {
        <button class="btn block" style="margin-top:10px" (click)="shown.set(shown() + 30)">{{ 'dash.showMore' | t }}</button>
      }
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
      .dash {
        display: inline-block;
        width: 16px;
        border-top: 1.5px dashed var(--ink-2);
      }
    }
    .m3 {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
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
    .mk {
      display: inline-flex;
      align-items: center;
      gap: 6px;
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
export class MacroHistory {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly macros = MACROS;

  readonly initial = input<Timeframe>(30);
  readonly height = input(150);
  /** Show the numbers of every bar below the chart. */
  readonly table = input(false);

  protected readonly tf = signal<Timeframe | null>(null);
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
  private readonly rows = computed(() => intakeRows(this.data, this.buckets(), this.grain()).map((r, i) => ({ ...r, i })));

  protected readonly stats = computed(() => {
    const days = finishedLogged(this.data, this.buckets().flatMap((b) => b.dates));
    return { avg: meanMacros(this.data, days), days: days.length, total: this.range().n - (this.range().to === this.data.today ? 1 : 0) };
  });

  protected readonly rangeText = computed(() => {
    if (this.tfNow() === 'all') return this.i18n.t('dash.allTime');
    const { from, to } = this.range();
    const o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: this.range().n > 300 ? 'numeric' : undefined };
    return `${this.i18n.date(from, o)} – ${this.i18n.date(to, o)}`.replace(/ р\./g, '');
  });

  private readonly max = computed(() => {
    let m = 1;
    for (const r of this.rows()) m = Math.max(m, r.avg?.kcal ?? 0, r.partial?.kcal ?? 0, r.target ?? 0);
    return m * 1.1;
  });

  protected readonly bars = computed<HBar[]>(() =>
    this.rows().map((r) => {
      const a = r.avg ?? r.partial;
      if (!a) return { h: 0 };
      const kcal = MACROS.map((m) => a[m] * KCAL_PER_G[m]);
      const sum = kcal.reduce((s, x) => s + x, 0) || 1;
      return {
        h: Math.max(0.02, a.kcal / this.max()),
        partial: !r.avg,
        segs: MACROS.map((m, k) => ({ w: Math.max(0.03, kcal[k] / sum), color: `var(--${m})` })),
      };
    }),
  );

  protected readonly targetLine = computed(() => this.rows().map((r) => (r.target === null ? null : r.target / this.max())));
  protected readonly labels = computed(() => (this.i18n.lang(), axisLabels(this.i18n, this.buckets(), this.grain())));
  protected readonly selRow = computed(() => {
    const i = this.selected();
    return i === null ? null : (this.rows()[i] ?? null);
  });

  protected title(i: number): string {
    return bucketTitle(this.i18n, this.buckets()[i], this.grain());
  }

  protected macroLine(a: { protein: number; fat: number; carbs: number }): string {
    const n = (v: number) => this.i18n.num(v);
    return `${this.i18n.t('macro.p')} ${n(a.protein)} · ${this.i18n.t('macro.f')} ${n(a.fat)} · ${this.i18n.t('macro.c')} ${n(a.carbs)}`;
  }

  /** Bars with food, newest first. */
  private readonly all = computed(() => [...this.rows()].filter((r) => r.avg).reverse());
  protected readonly tableRows = computed(() => this.all().slice(0, this.shown()));
  protected readonly moreRows = computed(() => this.all().length > this.shown());
}
