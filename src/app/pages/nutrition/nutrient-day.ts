import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataService, addDays, daysBetween } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Bar } from '../../shared/bar';
import { PageHeader } from '../../shared/page-header';
import { KcalRing } from '../overview/kcal-ring';
import { NutrientInfo } from './nutrient-info';

/** One nutrient on one day: summary against goal and averages, every source, timing by hour, data completeness. */
@Component({
  selector: 'app-nutrient-day',
  imports: [TPipe, RouterLink, PageHeader, Bar, KcalRing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .card {
      margin-top: 10px;
      h3 {
        margin: 0 0 10px;
        font-size: 15px;
        font-weight: 700;
      }
    }
    .first {
      margin-top: 0;
    }
    .cmp {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-top: 14px;
    }
    .cmp .spread {
      margin-bottom: 5px;
      font-size: 13.5px;
      align-items: baseline;
    }
    .src {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 0;
      border-bottom: 1px solid var(--line);
      font-size: 14px;
      &:last-child {
        border-bottom: 0;
      }
      .time {
        width: 44px;
        flex: none;
        color: var(--ink-3);
        font-variant-numeric: tabular-nums;
        font-size: 13px;
      }
      .nm {
        flex: 1;
        min-width: 0;
      }
    }
    .qa {
      font-size: 12.5px;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--surface-2);
      color: var(--ink-2);
      margin-left: 6px;
    }
    .hours {
      display: flex;
      align-items: flex-end;
      gap: 2px;
      height: 90px;
      span {
        flex: 1;
        border-radius: 2px 2px 0 0;
        min-height: 2px;
      }
    }
    .hlabs {
      display: flex;
      justify-content: space-between;
      margin-top: 4px;
      font-size: 12.5px;
      color: var(--ink-3);
    }
    .complete {
      display: flex;
      align-items: center;
      gap: 18px;
      --ring: 96px;
      b {
        font-size: 20px;
      }
    }
    .big-num {
      font-size: 22px;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
  `,
  template: `
    <main class="page">
      <app-page-header
        [title]="info.name(key())"
        [sub]="i18n.date(date(), { weekday: 'long', day: 'numeric', month: 'long' }) + (data.isFinished(date()) ? '' : ' · ' + ('dash.partialTag' | t))"
        [back]="true"
      />

      <section class="card first">
        <h3>{{ 'dash.summary' | t }}</h3>
        <div class="value">{{ info.fmt(value(), key()) }}<span class="unit">{{ info.unit(key()) }}</span></div>
        <div class="cmp">
          @for (r of rows(); track r.id) {
            <div>
              <div class="spread">
                <span>{{ r.label | t }}</span>
                <span class="num muted">{{ r.text }} · <b style="color:var(--ink)">{{ i18n.num(r.pct) }}%</b></span>
              </div>
              <app-bar [value]="value()" [max]="r.ref" [color]="info.color(key())" [height]="6" />
            </div>
          } @empty {
            <p class="muted small" style="margin:0">{{ 'dash.noCompare' | t }}</p>
          }
        </div>
        <p class="muted small" style="margin:14px 0 0">{{ goalText() }}</p>
      </section>

      <section class="card">
        <h3>{{ 'dash.allSources' | t }}</h3>
        @for (s of sources(); track s.id) {
          <div class="src">
            <span class="time">{{ s.time }}</span>
            <span class="nm">{{ s.name }}@if (s.quick) {<span class="qa">{{ 'dash.quick' | t }}</span>}</span>
            <b class="num">{{ info.fmt(s.v, key()) }} <span class="muted small">{{ info.unit(key()) }}</span></b>
          </div>
        } @empty {
          <p class="muted small" style="margin:6px 0 0">{{ 'dash.noEntriesDay' | t }}</p>
        }
      </section>

      <section class="card">
        <h3>{{ 'dash.byHour' | t }}</h3>
        @if (timing().peak !== null) {
          <div class="hours">
            @for (h of timing().hours; track $index) {
              <span [style.height.%]="timing().max ? (h / timing().max) * 100 : 0" [style.background]="info.color(key())" [style.opacity]="h > 0 ? 1 : 0.15"></span>
            }
          </div>
          <div class="hlabs"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>
          <p class="muted small" style="margin:10px 0 0">{{ 'dash.peak' | t: { h: timing().peakLabel, v: info.fmt(timing().peakValue, key()) + ' ' + info.unit(key()) } }}</p>
        } @else {
          <p class="muted small" style="margin:6px 0 0">{{ 'dash.noEntriesDay' | t }}</p>
        }
      </section>

      <section class="card">
        <h3>{{ 'dash.completeness' | t }}</h3>
        <div class="complete">
          <app-kcal-ring [ratio]="complete().pct / 100" [color]="info.color(key())">
            <b class="num">{{ complete().entries ? i18n.num(complete().pct) + '%' : '—' }}</b>
          </app-kcal-ring>
          <div>
            <b>{{ complete().label | t }}</b>
            <p class="muted small" style="margin:4px 0 0">{{ 'dash.completeHint' | t: { a: complete().reporting, b: complete().entries } }}</p>
          </div>
        </div>
      </section>

      <a class="btn block" style="margin-top:14px" [routerLink]="['/food']" [queryParams]="{ date: date() }">{{ 'dash.openDiary' | t }}</a>
    </main>
  `,
})
export class NutrientDayPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly info = inject(NutrientInfo);

  readonly key = input.required<string>();
  readonly date = input.required<string>();

  protected readonly value = computed(() => this.info.value(this.date(), this.key()));
  private readonly goal = computed(() => this.info.goal(this.key(), this.date()));

  /** Mean over the finished, logged days among the `n` days ending on the page's day, or since the first day of data (today is never counted). */
  private avg(n: number | 'all'): number | null {
    const vals: number[] = [];
    const count = n === 'all' ? Math.max(1, daysBetween(this.data.firstDataDate(), this.date()) + 1) : n;
    for (let i = 0; i < count; i++) {
      const d = addDays(this.date(), -i);
      if (this.data.isFinished(d) && this.data.isLogged(d)) vals.push(this.info.value(d, this.key()));
    }
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  }

  protected readonly rows = computed(() => {
    const v = this.value();
    const key = this.key();
    const g = this.goal();
    const out: { id: string; label: string; ref: number; text: string; pct: number }[] = [];
    const u = this.info.unit(key);
    if (!g.off && g.target) {
      out.push({
        id: 'goal',
        label: 'dash.vsTarget',
        ref: g.target,
        pct: (v / g.target) * 100,
        text: `${this.info.fmt(v, key)} / ${this.info.fmt(g.target, key)} ${u}`,
      });
    }
    for (const n of [7, 30, 'all'] as const) {
      // "all time" only says something new once the history is longer than the 30-day row
      if (n === 'all' && daysBetween(this.data.firstDataDate(), this.date()) < 30) continue;
      const a = this.avg(n);
      if (a) {
        out.push({
          id: 'avg' + n,
          label: n === 7 ? 'dash.vsWeek' : n === 30 ? 'dash.vsMonth' : 'hist.vsAll',
          ref: a,
          pct: (v / a) * 100,
          text: `${this.info.fmt(v, key)} / ${this.info.fmt(a, key)} ${u}`,
        });
      }
    }
    return out;
  });

  protected readonly goalText = computed(() => {
    const g = this.goal();
    if (g.off || g.target === null) return this.i18n.t('dash.noGoal');
    const t = `${this.info.fmt(g.target, this.key())} ${this.info.unit(this.key())}`;
    return this.i18n.t(g.upper ? 'dash.activeMax' : 'dash.activeGoal', { v: t });
  });

  private readonly entries = computed(() => this.data.day(this.date()).entries);

  protected readonly sources = computed(() =>
    this.entries()
      .map((e) => ({
        id: e.id,
        time: this.data.entryTime(e),
        name: this.data.entryName(e, this.i18n.lang()),
        quick: !!e.quick,
        v: this.info.entryValue(e, this.key()) ?? 0,
      }))
      .filter((s) => s.v > 0)
      .sort((a, b) => b.v - a.v),
  );

  protected readonly timing = computed(() => {
    const hours = Array<number>(24).fill(0);
    for (const e of this.entries()) {
      const h = Math.min(23, Math.max(0, Number(this.data.entryTime(e).slice(0, 2)) || 0));
      hours[h] += this.info.entryValue(e, this.key()) ?? 0;
    }
    const max = Math.max(...hours);
    const peak = max > 0 ? hours.indexOf(max) : null;
    return {
      hours,
      max,
      peak,
      peakLabel: peak === null ? '' : `${String(peak).padStart(2, '0')}:00`,
      peakValue: max,
    };
  });

  /** Share of the day's entries whose food reports this nutrient. */
  protected readonly complete = computed(() => {
    const list = this.entries();
    const reporting = list.filter((e) => this.info.entryValue(e, this.key()) !== null).length;
    const pct = list.length ? (reporting / list.length) * 100 : 0;
    const label = !list.length || reporting === 0 ? 'dash.c.none' : pct >= 90 ? 'dash.c.excellent' : pct >= 70 ? 'dash.c.good' : pct >= 50 ? 'dash.c.fair' : 'dash.c.low';
    return { entries: list.length, reporting, pct, label };
  });
}
