import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { METRIC_COLOR, nutrientColor, tint } from '../../core/colors';
import { DataService, addDays, daysBetween } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Bar } from '../../shared/bar';
import { Icon } from '../../shared/icon';
import { PageHeader } from '../../shared/page-header';
import { CheckInSection } from './checkin';

/** Strategy tab: countdown to the next target update, current targets, weight goal. */
@Component({
  selector: 'app-plan',
  imports: [TPipe, Icon, Bar, RouterLink, PageHeader, CheckInSection],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <app-page-header [title]="'nav.plan' | t" />
      <app-checkin-section />

      <div class="chips-row">
        <button class="chip" [disabled]="!st().canUpdate || data.targetMode() !== 'engine'" (click)="data.checkInNow()">
          <app-icon name="refresh" [size]="15" [style.color]="C.expenditure" />{{ 'mo.plan.early' | t }}
        </button>
        <button class="chip" (click)="newGoal()"><app-icon name="plus" [size]="15" [style.color]="C.weight" />{{ 'mo.plan.newGoal' | t }}</button>
        <a class="chip" routerLink="/plan/goal"><app-icon name="edit" [size]="15" [style.color]="C.weight" />{{ 'mo.plan.editGoal' | t }}</a>
        <a class="chip" routerLink="/plan/macros"><app-icon name="sliders" [size]="15" [style.color]="C.intake" />{{ 'plan.macros' | t }}</a>
        <a class="chip" routerLink="/plan/history"><app-icon name="note" [size]="15" />{{ 'mo.plan.history' | t }}</a>
      </div>

      <section class="card countdown">
        <div class="ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="52" class="track" />
            <circle cx="60" cy="60" r="52" class="fill" [attr.stroke-dasharray]="ring()" />
          </svg>
          <div class="center">
            @if (st().inDays === 0) {
              <b class="big-num small-num">{{ 'plan.todayShort' | t }}</b>
            } @else {
              <b class="big-num">{{ st().inDays }}</b>
              <span class="ring-unit muted small">{{ 'plan.days' | t }}</span>
            }
          </div>
        </div>
        <div class="cd-text">
          <b>{{ (st().inDays === 0 ? 'checkin.today' : 'mo.plan.nextOn') | t: { d: nextDate() } }}</b>
          <span class="chip-static">{{ 'targets.mode.' + data.targetMode() | t }}</span>
          <span class="muted small">{{ 'checkin.dayIs' | t: { d: dayName() } }}</span>
          @if (data.lastCheckIn(); as c) {
            <span class="muted small">{{ 'checkin.last' | t: { d: i18n.date(c.date) } }}</span>
          }
        </div>
      </section>

      <h2 class="sec-title">{{ 'mo.plan.now' | t }}</h2>
      <a class="card program" routerLink="/plan/goal">
        <span class="pi" [style.background]="tint(C.weight)" [style.color]="C.weight"><app-icon name="goal" [size]="20" /></span>
        <span class="pt">
          <b>{{ 'goal.type.' + g().type | t }}</b>
          <span class="muted small">{{ started() }}</span>
        </span>
        <app-icon name="right" [size]="18" />
      </a>

      <div class="macros">
        @for (m of tiles(); track m.key) {
          <a class="tile" routerLink="/plan/macros">
            <span class="row label" style="gap:6px">{{ 'macro.' + m.key | t }}</span>
            <b class="tv num">{{ i18n.num(m.value) }}<span class="unit"> {{ (m.key === 'kcal' ? 'unit.kcal' : 'unit.g') | t }}</span></b>
            @if (m.pct !== null) {
              <app-bar [value]="m.pct" [max]="100" [color]="color(m.key)" [height]="4" />
              <span class="muted small">{{ i18n.num(m.pct) }}% {{ 'mo.plan.ofKcal' | t }}</span>
            } @else {
              <span class="muted small">{{ 'targets.mode.' + data.targetMode() | t }}</span>
            }
          </a>
        }
      </div>

      <h2 class="sec-title">{{ 'mo.plan.weightGoal' | t }}</h2>
      <section class="card wg">
        <div class="wg-grid">
          <div><span class="label">{{ 'mo.plan.start' | t }}</span><b class="num">{{ i18n.num(g().startKg, 1) }} {{ 'unit.kg' | t }}</b></div>
          <div><span class="label">{{ 'mo.plan.current' | t }}</span><b class="num">{{ i18n.num(data.trendKg(), 1) }} {{ 'unit.kg' | t }}</b></div>
          <div><span class="label">{{ 'mo.plan.target' | t }}</span><b class="num">{{ i18n.num(g().targetKg, 1) }} {{ 'unit.kg' | t }}</b></div>
        </div>
        <app-bar [value]="pct()" [max]="100" [color]="C.weight" [height]="8" />
        <div class="spread muted small" style="margin-top:8px">
          <span>{{ i18n.num(pct()) }}%</span>
          <span>{{ eta() }}</span>
        </div>
        <div class="divider"></div>
        <div class="grid-2">
          <div>
            <div class="label">{{ 'goal.rateActual' | t }}</div>
            <div class="num"><b>{{ rate(data.weeklyRateKg()) }}</b> {{ 'unit.kgWeek' | t }}</div>
          </div>
          <div>
            <div class="label">{{ 'goal.rateTarget' | t }}</div>
            <div class="num"><b>{{ rate(planned()) }}</b> {{ 'unit.kgWeek' | t }}</div>
          </div>
        </div>
      </section>
    </main>
  `,
  styles: `
    .chips-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 0 0 14px;
      .chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        text-decoration: none;
        min-height: 44px;
        &:disabled {
          opacity: 0.4;
        }
      }
    }
    .countdown {
      display: flex;
      align-items: center;
      gap: 18px;
    }
    .ring {
      position: relative;
      width: 112px;
      height: 112px;
      flex: none;
      svg {
        width: 100%;
        height: 100%;
        transform: rotate(-90deg);
      }
      circle {
        fill: none;
        stroke-width: 9;
        stroke-linecap: round;
      }
      .track {
        stroke: var(--track);
      }
      .fill {
        stroke: var(--kcal);
      }
      .center {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 3px;
      }
    }
    .big-num {
      font-size: 38px;
      font-weight: 800;
      line-height: 1;
    }
    .small-num {
      font-size: 18px;
    }
    .cd-text {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 5px;
    }
    .chip-static {
      border: 1px solid var(--line);
      border-radius: 999px;
      padding: 3px 10px;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ink-2);
    }
    .sec-title {
      margin: 24px 2px 10px;
      font-size: 18px;
      font-weight: 750;
      font-family: var(--display);
      font-stretch: 118%;
    }
    .program {
      display: flex;
      align-items: center;
      gap: 12px;
      color: inherit;
      text-decoration: none;
    }
    .pi {
      width: 40px;
      height: 40px;
      border-radius: 12px;
      background: var(--surface-2);
      display: grid;
      place-items: center;
    }
    .pt {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .macros {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-top: 10px;
    }
    .tile {
      background: var(--surface);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 3px;
      color: inherit;
      text-decoration: none;
    }
    .tv {
      font-size: 24px;
      font-weight: 750;
      .unit {
        font-size: 13px;
        font-weight: 500;
        color: var(--ink-3);
      }
    }
    .wg-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-bottom: 12px;
      > div {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      b {
        font-size: 17px;
      }
    }
  `,
})
export class PlanPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  private readonly router = inject(Router);
  protected readonly st = this.data.checkInStatus;
  protected readonly g = this.data.goal;
  protected readonly C = METRIC_COLOR;
  protected readonly tint = tint;
  protected readonly color = nutrientColor;

  protected readonly targets = computed(() => this.data.targets(this.data.today));

  /** Tiles in the usual order: calories, then protein, fat, carbs (grams and share of calories). */
  protected readonly tiles = computed(() => {
    const t = this.targets();
    const kcal = t.protein * 4 + t.fat * 9 + t.carbs * 4;
    const pct = (k: 'protein' | 'fat' | 'carbs') => (kcal > 0 ? ((t[k] * (k === 'fat' ? 9 : 4)) / kcal) * 100 : null);
    return [
      { key: 'kcal' as const, value: t.kcal, pct: null },
      { key: 'protein' as const, value: t.protein, pct: pct('protein') },
      { key: 'fat' as const, value: t.fat, pct: pct('fat') },
      { key: 'carbs' as const, value: t.carbs, pct: pct('carbs') },
    ];
  });

  protected readonly ring = computed(() => {
    const len = 2 * Math.PI * 52;
    const done = Math.max(0, Math.min(1, 1 - this.st().inDays / 7));
    return `${len * done} ${len}`;
  });
  protected readonly nextDate = computed(() => this.i18n.date(addDays(this.data.today, this.st().inDays), { weekday: 'long', day: 'numeric', month: 'long' }));
  protected readonly dayName = computed(() => this.i18n.date(addDays('2024-01-01', this.data.checkInDay()), { weekday: 'long' }));

  protected readonly started = computed(() => {
    const n = Math.max(0, daysBetween(this.g().startDate, this.data.today));
    return n === 0 ? this.i18n.t('mo.plan.justStarted') : this.i18n.t('mo.plan.startedAgo', { n });
  });

  protected readonly pct = computed(() => {
    const g = this.g();
    const total = g.targetKg - g.startKg;
    if (Math.abs(total) < 0.05) return 100;
    return Math.max(0, Math.min(100, ((this.data.trendKg() - g.startKg) / total) * 100));
  });
  protected readonly planned = computed(() => (this.g().type === 'maintain' ? 0 : (this.g().ratePct / 100) * this.data.trendKg()));
  protected readonly eta = computed(() => {
    const rate = Math.abs(this.planned());
    if (rate < 0.01) return '';
    const g = this.g();
    const left = g.type === 'gain' ? g.targetKg - this.data.trendKg() : this.data.trendKg() - g.targetKg;
    if (left < 0.05) return '';
    const weeks = left / rate;
    return this.i18n.date(addDays(this.data.today, Math.round(weeks * 7)), { month: 'short', year: 'numeric' });
  });

  protected rate(v: number): string {
    return (v > 0.004 ? '+' : v < -0.004 ? '−' : '') + this.i18n.num(Math.abs(v), 2);
  }

  /** A new goal restarts from today's trend weight; the goal page asks to confirm. */
  protected newGoal() {
    this.router.navigate(['/plan/goal'], { queryParams: { new: 1 } });
  }
}
