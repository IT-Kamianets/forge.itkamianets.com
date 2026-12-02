import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { METRIC_COLOR } from '../../core/colors';
import { DataService, addDays, weekday } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Macros } from '../../core/models';
import { Bar } from '../../shared/bar';
import { Icon } from '../../shared/icon';
import { StackBar, StackBars } from '../../shared/charts';
import { Sheet } from '../../shared/sheet';
import { KcalRing } from './kcal-ring';

export type HeroId = 'day' | 'week' | 'balance';
const MACROS = ['protein', 'fat', 'carbs'] as const;
const KCAL_PER_G = { protein: 4, fat: 9, carbs: 4 } as const;
/** The week chart is at least 120 % of the day's target tall, so the target line sits below the top; bigger days stretch it. */
const WEEK_SCALE = 1.2;

/**
 * The top of Overview: labelled tabs over a swipeable strip of three cards:
 * the week (stacked macro bars), the 30-day energy balance and today.
 */
@Component({
  selector: 'app-hero',
  imports: [TPipe, Bar, RouterLink, StackBars, Sheet, KcalRing, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hero.html',
  styleUrl: './hero.scss',
})
export class Hero {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly macros = MACROS;
  protected readonly M = METRIC_COLOR;

  private readonly strip = viewChild.required<ElementRef<HTMLElement>>('strip');
  protected readonly cards = computed(() =>
    this.data
      .heroCards()
      .filter((c) => c.visible && (c.id === 'day' || c.id === 'week' || c.id === 'balance'))
      .map((c) => c.id as HeroId),
  );
  protected readonly active = signal(0);
  /** Shared by the week and day cards: show what is left instead of what was eaten. */
  protected readonly remaining = signal(false);
  /** Balance card: compare intake with expenditure or with targets. */
  protected readonly compare = signal<'exp' | 'target'>('exp');
  protected readonly picked = signal<number | null>(null);
  protected readonly sheetDate = signal<string | null>(null);

  protected max(a: number, b: number): number {
    return Math.max(a, b);
  }

  protected fmt(v: number): string {
    return this.i18n.num(Math.round(v));
  }

  protected signed(v: number, d = 0): string {
    return (v > 0 ? '+' : v < 0 ? '−' : '') + this.i18n.num(Math.abs(v), d);
  }

  // ---------- day ----------
  protected readonly today = computed(() => this.data.dayTotals(this.data.today));
  protected readonly target = computed(() => this.data.targets(this.data.today));
  protected readonly dayRatio = computed(() => this.today().kcal / Math.max(1, this.target().kcal));
  protected readonly dayPct = computed(() => Math.round(this.dayRatio() * 100));

  protected show(m: keyof Macros): number {
    const v = this.today()[m];
    return this.remaining() ? Math.max(0, this.target()[m] - v) : v;
  }

  // ---------- week ----------
  protected readonly week = computed(() => {
    const start = addDays(this.data.today, -weekday(this.data.today));
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i);
      return {
        date,
        t: this.data.dayTotals(date),
        g: this.data.targets(date),
        logged: this.data.isLogged(date),
        finished: this.data.isFinished(date),
        today: date === this.data.today,
        future: date > this.data.today,
      };
    });
  });

  /** Chart height as a share of the target: the real values fit (no clamping), the target line sits at 1 / scale. */
  protected readonly weekScale = computed(() =>
    Math.max(WEEK_SCALE, ...this.week().filter((d) => d.logged && !d.future).map((d) => (d.t.kcal / Math.max(1, d.g.kcal)) * 1.04)),
  );

  protected readonly weekBars = computed<StackBar[]>(() => {
    const rem = this.remaining();
    const scale = this.weekScale();
    return this.week().map((d) => {
      const label = this.i18n.date(d.date, { weekday: 'short' });
      const sub = String(Number(d.date.slice(8)));
      const goal = Math.max(1, d.g.kcal);
      const base = { label, sub, strong: d.today, partial: d.today };
      if (rem) {
        // what is left: only for today and the days ahead, as an outlined bar
        if (d.date < this.data.today) return { ...base, h: 0, segs: [] };
        const left = Math.max(0, goal - d.t.kcal);
        return {
          ...base,
          h: Math.min(scale, left / goal) / scale,
          segs: [],
          ghost: true,
          top: left > 0 ? this.fmt(left) : undefined,
        };
      }
      if (d.future || !d.logged) return { ...base, h: 0, segs: [] };
      const kcal = MACROS.map((m) => d.t[m] * KCAL_PER_G[m]);
      const sum = kcal.reduce((a, b) => a + b, 0) || 1;
      return {
        ...base,
        h: Math.min(scale, d.t.kcal / goal) / scale,
        segs: MACROS.map((m, i) => ({ w: Math.max(0.05, kcal[i] / sum), color: `var(--${m})` })),
        top: this.fmt(d.t.kcal),
      };
    });
  });

  protected readonly weekLine = computed(() => 1 / this.weekScale());
  protected readonly weekLineLabel = computed(() => this.i18n.t('dash.lineTarget', { n: this.fmt(this.target().kcal) }));

  protected readonly weekCaption = computed(() => {
    const w = this.week();
    if (this.remaining()) {
      const left = w
        .filter((d) => d.date >= this.data.today)
        .reduce((s, d) => s + Math.max(0, d.g.kcal - d.t.kcal), 0);
      return this.i18n.t('dash.weekLeft', { n: this.fmt(left) });
    }
    // the average counts finished days only; today is shown on its own
    const done = w.filter((d) => d.logged && d.finished);
    const parts: string[] = [];
    if (done.length) {
      const avg = done.reduce((s, d) => s + d.t.kcal, 0) / done.length;
      parts.push(this.i18n.t('dash.weekAvg', { n: this.fmt(avg), d: done.length }));
    }
    if (done.length && w.some((d) => d.today && d.logged)) parts.push(this.i18n.t('dash.todayRunning'));
    else if (w.some((d) => d.today && d.logged)) parts.push(this.i18n.t('dash.todaySoFar'));
    return parts.join(' · ');
  });

  /** Day breakdown (tap a bar). */
  protected readonly sheetDay = computed(() => {
    const date = this.sheetDate();
    if (!date) return null;
    const t = this.data.dayTotals(date);
    const g = this.data.targets(date);
    return {
      date,
      t,
      g,
      ratio: t.kcal / Math.max(1, g.kcal),
      left: Math.max(0, Math.round(g.kcal - t.kcal)),
      pct: Object.fromEntries(MACROS.map((m) => [m, g[m] > 0 ? (t[m] / g[m]) * 100 : 0])) as Record<(typeof MACROS)[number], number>,
    };
  });

  protected pickDay(i: number) {
    this.sheetDate.set(this.week()[i].date);
  }

  // ---------- balance ----------
  protected readonly balance = computed(() => {
    // the 30 finished days ending yesterday
    const days = Array.from({ length: 30 }, (_, i) => addDays(this.data.today, i - 30));
    const exp = new Map(this.data.expenditure().map((e) => [e.date, e.kcal]));
    const mode = this.compare();
    const rows = days.map((d) => {
      const intake = this.data.isFinished(d) && this.data.isLogged(d) ? this.data.dayTotals(d).kcal : null;
      const ref = mode === 'exp' ? (exp.get(d) ?? null) : this.data.targets(d).kcal;
      return { d, intake, ref, bal: intake !== null && ref !== null ? intake - ref : null };
    });
    const logged = rows.filter((r) => r.intake !== null);
    const withBal = rows.filter((r) => r.bal !== null);
    const max = Math.max(...rows.map((r) => Math.max(r.intake ?? 0, r.ref ?? 0)), 1) * 1.08;
    const avgBal = withBal.length ? withBal.reduce((s, r) => s + r.bal!, 0) / withBal.length : null;
    const avgRef = withBal.length ? withBal.reduce((s, r) => s + r.ref!, 0) / withBal.length : null;

    // line of the reference (expenditure or target) over the bars
    const refPath = rows
      .map((r, i) => (r.ref === null ? null : `${i + 0.5},${(100 - (r.ref / max) * 100).toFixed(1)}`))
      .filter((p): p is string => p !== null)
      .map((p, i) => (i ? 'L' : 'M') + p)
      .join('');

    return { rows, max, n: logged.length, avgBal, avgRef, refPath };
  });

  protected readonly pickedRow = computed(() => {
    const i = this.picked();
    return i === null ? null : this.balance().rows[i];
  });

  protected pickBar(i: number) {
    if (this.balance().rows[i].intake === null) return;
    this.picked.update((p) => (p === i ? null : i));
  }

  protected setCompare(m: 'exp' | 'target') {
    this.compare.set(m);
  }

  // ---------- carousel ----------
  protected go(i: number) {
    const el = this.strip().nativeElement;
    el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  }

  protected onScroll() {
    const el = this.strip().nativeElement;
    this.active.set(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  }
}
