import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { METRIC_COLOR } from '../../core/colors';
import { DataService, addDays } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Bar } from '../../shared/bar';
import { Spark } from '../../shared/spark';
import { PageHeader } from '../../shared/page-header';

/** Insights hub: four cards that lead to the detail pages. */
@Component({
  selector: 'app-insights-page',
  imports: [TPipe, RouterLink, PageHeader, Spark, Bar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .tile {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 14px;
      min-height: 150px;
      color: inherit;
      text-decoration: none;
      &.card + .card {
        margin-top: 0;
      }
      app-spark,
      app-bar {
        margin: 10px 0 8px;
      }
    }
    .t-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      font-size: 15px;
    }
    .t-sub {
      font-size: 12.5px;
      color: var(--ink-3);
    }
    .t-val {
      margin-top: auto;
      font-size: 13px;
      color: var(--ink-3);
      b {
        font-size: 21px;
        font-weight: 750;
        color: var(--ink);
        font-family: var(--display);
        font-stretch: 112%;
      }
    }
    .t-empty {
      margin-top: auto;
      font-size: 12.5px;
      color: var(--ink-3);
    }
  `,
  template: `
    <main class="page">
      <app-page-header [title]="'dash.insights' | t" [back]="true" />
      <div class="grid">
        <a class="tile card" routerLink="/expenditure">
          <span class="t-title">{{ 'tile.expenditure' | t }}</span>
          <span class="t-sub">{{ 'dash.last7' | t }}</span>
          <app-spark [values]="exp()" [color]="M.expenditure" />
          <span class="t-val"><b>{{ i18n.num(data.tdee()) }}</b> {{ 'unit.kcal' | t }}</span>
        </a>

        <a class="tile card" routerLink="/weight">
          <span class="t-title">{{ 'tile.weight' | t }}</span>
          <span class="t-sub">{{ 'dash.last7' | t }}</span>
          @if (data.weighIns().length) {
            <app-spark [values]="weight()" [color]="M.weight" />
            <span class="t-val"><b>{{ i18n.num(data.trendKg(), 1) }}</b> {{ 'unit.kg' | t }}</span>
          } @else {
            <span class="t-empty">{{ 'dash.logFirstWeight' | t }}</span>
          }
        </a>

        <a class="tile card" routerLink="/history/balance">
          <span class="t-title">{{ 'dash.energyBalance' | t }}</span>
          <span class="t-sub">{{ balance().sub }}</span>
          @if (balance().value !== null) {
            <app-spark [values]="balance().spark" [color]="M.intake" />
            <span class="t-val"><b>{{ balance().value! > 0 ? '+' : balance().value! < 0 ? '−' : '' }}{{ i18n.num(balance().abs) }}</b> {{ 'unit.kcal' | t }}</span>
          } @else {
            <span class="t-empty">{{ 'dash.noBalance' | t }}</span>
          }
        </a>

        <a class="tile card" routerLink="/plan">
          <span class="t-title">{{ 'dash.goalProgress' | t }}</span>
          <span class="t-sub">{{ 'dash.since' | t: { date: since() } }}</span>
          <app-bar [value]="goal().pct" [max]="100" [color]="M.weight" [height]="8" />
          <span class="t-val"><b>{{ i18n.num(goal().pct) }}%</b> · {{ 'dash.goalKg' | t: { kg: i18n.num(data.goal().targetKg, 1) } }}</span>
        </a>
      </div>
    </main>
  `,
})
export class InsightsPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly M = METRIC_COLOR;

  protected readonly exp = computed(() => this.data.expenditure().slice(-7).map((e) => e.kcal));
  protected readonly weight = computed(() => this.data.trend().slice(-7).map((t) => t.kg));

  /** Intake minus our expenditure estimate for the latest finished logged day (never today: it is still being eaten). */
  protected readonly balance = computed(() => {
    const exp = new Map(this.data.expenditure().map((e) => [e.date, e.kcal]));
    const bal = (d: string): number | null => {
      const e = exp.get(d);
      return this.data.isFinished(d) && this.data.isLogged(d) && e !== undefined ? this.data.dayTotals(d).kcal - e : null;
    };
    let last: string | null = null;
    for (let i = 1; i < 60; i++) {
      const d = addDays(this.data.today, -i);
      if (bal(d) !== null) {
        last = d;
        break;
      }
    }
    const spark: number[] = [];
    for (let i = 7; i >= 1; i--) {
      const b = bal(addDays(this.data.today, -i));
      if (b !== null) spark.push(b);
    }
    const value = last ? bal(last) : null;
    const sub = last === null ? this.i18n.t('dash.last7') : last === addDays(this.data.today, -1) ? this.i18n.t('pick.yesterday') : this.i18n.date(last);
    return { value, abs: Math.abs(Math.round(value ?? 0)), spark, sub };
  });

  /** Share of the way from the start weight to the target (wrong direction counts as 0). */
  protected readonly goal = computed(() => {
    const g = this.data.goal();
    const total = g.targetKg - g.startKg;
    const pct = Math.abs(total) < 0.05 ? 100 : Math.max(0, Math.min(100, ((this.data.trendKg() - g.startKg) / total) * 100));
    return { pct };
  });

  protected readonly since = computed(() => this.i18n.date(this.data.goal().startDate));
}
