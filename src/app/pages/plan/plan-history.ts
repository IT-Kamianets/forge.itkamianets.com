import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DataService } from '../../core/data.service';
import { METRIC_COLOR } from '../../core/colors';
import { macroTargets } from '../../core/engine';
import { I18n, TPipe } from '../../core/i18n.service';
import { PageHeader } from '../../shared/page-header';

/** Every target update: expenditure, trend weight and the targets it produced. */
@Component({
  selector: 'app-plan-history',
  imports: [TPipe, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page detail-page">
      <app-page-header [title]="'plan.history' | t" [back]="true" />
      <div class="card list">
        @for (r of rows(); track r.date) {
          <div class="hrow">
            <div class="spread">
              <b>{{ i18n.date(r.date, { day: 'numeric', month: 'long', year: 'numeric' }) }}</b>
              <span class="muted small num wt">{{ i18n.num(r.trendKg, 1) }} {{ 'unit.kg' | t }}</span>
            </div>
            <div class="muted small num">
              {{ 'targets.expenditure' | t }} {{ i18n.num(r.expenditure) }} {{ 'unit.kcal' | t }} →
              {{ i18n.num(r.t.kcal) }} {{ 'unit.kcal' | t }} · {{ 'macro.p' | t }} {{ r.t.protein }} · {{ 'macro.f' | t }} {{ r.t.fat }} · {{ 'macro.c' | t }} {{ r.t.carbs }}
            </div>
          </div>
        } @empty {
          <p class="muted small">{{ 'plan.noHistory' | t }}</p>
        }
      </div>
      @if (rows().length <= 1) {
        <p class="few">{{ 'mo.plan.historyFew' | t }}</p>
      }
      <p class="muted small">{{ 'plan.historyHint' | t }}</p>
    </main>
  `,
  styles: `
    .wt { display: inline-flex; align-items: center; gap: 6px; }
    .few { margin: 14px 2px; font-size: 14.5px; line-height: 1.45; color: var(--ink-2); }
    .list {
      padding: 2px 14px;
    }
    .hrow {
      padding: 10px 0;
      border-bottom: 1px solid var(--line);
      display: flex;
      flex-direction: column;
      gap: 3px;
      &:last-child {
        border-bottom: 0;
      }
    }
  `,
})
export class PlanHistoryPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly C = METRIC_COLOR;

  /** Targets are shown with today's goal and sliders, so they match what the engine would set now. */
  protected readonly rows = computed(() =>
    [...this.data.checkIns()].reverse().map((c) => ({
      ...c,
      t: macroTargets({
        expenditure: c.expenditure,
        weightKg: c.trendKg,
        goal: this.data.goal().type,
        ratePct: this.data.goal().ratePct,
        proteinPerKg: this.data.proteinPerKg(),
        fatPct: this.data.fatPct(),
      }),
    })),
  );
}
