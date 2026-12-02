import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Icon } from '../../shared/icon';
import { groupByMonth } from '../../shared/month-groups';
import { PageHeader } from '../../shared/page-header';
import { Timeframe, TimeframePills } from '../../shared/timeframe';
import { TrendChart, TrendSeries } from '../../shared/trend-chart';
import { WeighCalendar } from './weigh-calendar';
import { WeightSheet } from './weight-sheet';
import { BODY_STYLES, METRIC_COLOR, signed, windowStart } from './body-shared';

const PAGE = 60;

/** Weigh-ins: the scale values as they were, a calendar to add or fix any day, and the full list. */
@Component({
  selector: 'app-scale-weight',
  imports: [TPipe, PageHeader, TimeframePills, TrendChart, Icon, WeightSheet, WeighCalendar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <app-page-header [title]="'bd.sc.title' | t" [back]="true">
        <button class="icon-btn raised" (click)="open(data.today)" [attr.aria-label]="'bd.sc.add' | t"><app-icon name="plus" [size]="18" /></button>
      </app-page-header>
      <app-timeframe [value]="tf()" (valueChange)="tf.set($event); shown.set(60)" />

      <section class="card" style="margin-top:12px">
        <div class="stats">
          <div>
            <div class="label">{{ 'bd.sc.last' | t }}</div>
            <div class="big">{{ lastW() ? i18n.num(lastW()!.kg, 1) : '—' }}<span class="value"><span class="unit"> {{ 'unit.kg' | t }}</span></span></div>
          </div>
          <div class="r">
            <div class="label">{{ 'bd.change' | t }}</div>
            <div class="value num">{{ scaleChange() === null ? '—' : signed(scaleChange()!, 1) }}<span class="unit"> {{ 'unit.kg' | t }}</span></div>
          </div>
        </div>
        <div class="muted small range">
          @if (lastW(); as w) {
            {{ i18n.date(w.date) }} · {{ 'bd.wt.inPeriod' | t: { n: inPeriod().length } }}
          } @else {
            {{ 'bd.noData' | t }}
          }
        </div>
        <div style="margin-top:12px">
          <app-trend-chart [series]="series()" [window]="tf()" unit="kg" [digits]="1" [height]="200" [ariaLabel]="'bd.sc.title' | t" />
        </div>
        <p class="chart-hint">{{ 'hint.scale' | t }}</p>
      </section>

      <section class="sec">
        <h2 class="sec-title">{{ 'dash.weighCalendar' | t }}</h2>
        <div class="card" style="padding:12px">
          <app-weigh-calendar />
        </div>
      </section>

      <section class="sec">
        <h2 class="sec-title">{{ 'bd.sc.all' | t }}</h2>
        @for (g of groups(); track g.key) {
          <div class="month">{{ g.label }}</div>
          <div class="card hist">
            @for (w of g.items; track w.date) {
              <button class="hrow" (click)="open(w.date)">
                <span class="d">{{ i18n.date(w.date, { weekday: 'short', day: 'numeric', month: 'short' }) }}</span>
                <span class="v">
                  {{ i18n.num(w.kg, 1) }} {{ 'unit.kg' | t }}
                  @if (w.bf !== undefined) {
                    <span class="muted small" style="font-weight:500"> · {{ 'bd.sc.bfShort' | t }} {{ i18n.num(w.bf, 1) }}%</span>
                  }
                </span>
              </button>
            }
          </div>
        } @empty {
          <div class="empty-note">
            <b>{{ 'bd.sc.empty' | t }}</b>
            <p class="muted small" style="margin:4px 0 0">{{ 'bd.sc.emptyHint' | t }}</p>
          </div>
        }
        @if (more()) {
          <button class="btn block" style="margin-top:10px" (click)="shown.set(shown() + 60)">{{ 'dash.showMore' | t }}</button>
        }
      </section>
    </main>

    @if (sheet(); as d) {
      <app-weight-sheet [initialDate]="d" (closed)="sheet.set(null)" />
    }
  `,
  styles: BODY_STYLES,
})
export class ScaleWeightPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  /** \`?add=1\` (quick action) opens the weigh-in sheet; \`t\` is a cache buster. */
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

  private readonly start = computed(() => windowStart(this.data.today, this.tf(), this.data.weighIns()[0]?.date ?? this.data.today));
  protected readonly lastW = computed(() => this.data.weighIns().at(-1));
  protected readonly inPeriod = computed(() => this.data.weighIns().filter((w) => w.date >= this.start()));
  /** Last minus first weigh-in of the chosen period. */
  protected readonly scaleChange = computed(() => {
    const ws = this.inPeriod();
    return ws.length > 1 ? ws[ws.length - 1].kg - ws[0].kg : null;
  });

  protected readonly series = computed<TrendSeries[]>(() => {
    this.i18n.lang();
    return [
      {
        name: this.i18n.t('bd.scaleDots'),
        color: METRIC_COLOR.scale,
        dots: true,
        points: this.data.weighIns().map((w) => ({ date: w.date, value: w.kg })),
      },
    ];
  });

  protected readonly shown = signal(PAGE);
  protected readonly more = computed(() => this.inPeriod().length > this.shown());
  /** Newest first, a page at a time (a long period has hundreds of weigh-ins). */
  protected readonly groups = computed(() =>
    groupByMonth(this.inPeriod().slice().reverse().slice(0, this.shown()), (w) => w.date, this.i18n),
  );
}
