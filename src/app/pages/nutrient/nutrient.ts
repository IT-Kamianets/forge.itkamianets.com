import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataService } from '../../core/data.service';
import { foodEmoji } from '../../core/foods.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Icon } from '../../shared/icon';
import { BarChart, Point } from '../../shared/charts';
import { groupByMonth } from '../../shared/month-groups';
import { PageHeader } from '../../shared/page-header';
import { Bucket, Grain, bucketsOf, grainFor, labelIndices, mean, periodRange } from '../../shared/period';
import { bucketTitle } from '../history/history-data';
import { Timeframe, TimeframePills } from '../../shared/timeframe';
import { NUTRIENT_ABOUT } from '../nutrition/nutrient-about';
import { NutrientBar } from '../nutrition/nutrient-bar';
import { NutrientInfo } from '../nutrition/nutrient-info';

const PAGE = 60;

/** One nutrient: average and daily chart over a chosen period, about text, today, top sources, history. */
@Component({
  selector: 'app-nutrient',
  host: { '[style.--band-color]': 'color()' },
  imports: [TPipe, Icon, BarChart, RouterLink, PageHeader, TimeframePills, NutrientBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './nutrient.html',
  styleUrl: './nutrient.scss',
})
export class NutrientPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly info = inject(NutrientInfo);

  /** Route parameter. */
  readonly key = input.required<string>();

  protected readonly tf = signal<Timeframe>(7);
  protected readonly shown = signal(PAGE);

  protected readonly known = computed(() => this.info.has(this.key()));
  protected readonly name = computed(() => this.info.name(this.key()));
  protected readonly unit = computed(() => this.info.unit(this.key()));
  protected readonly color = computed(() => this.info.color(this.key()));
  protected readonly about = computed(() => {
    const a = NUTRIENT_ABOUT[this.key()];
    return a ? this.i18n.name(a) : '';
  });
  protected readonly goalLink = computed(() => {
    if (this.info.isMicro(this.key())) return ['/nutrient', this.key(), 'goal'];
    if (this.info.isMacro(this.key())) return ['/plan/macros'];
    return null;
  });

  protected readonly todayGoal = computed(() => this.info.goal(this.key(), this.data.today));
  protected readonly todayValue = computed(() => this.info.value(this.data.today, this.key()));
  protected readonly todayLine = computed(() => this.info.line(this.key(), this.todayValue(), this.todayGoal()));
  protected readonly todayPct = computed(() => {
    const t = this.todayGoal().target;
    return t ? (this.todayValue() / t) * 100 : null;
  });

  // ---------- window ----------

  /** Days of the chosen period, from the first day with any data to today for "All". */
  protected readonly dates = computed(() => this.buckets().flatMap((b) => b.dates));
  private readonly range = computed(() => periodRange(this.tf(), this.data.today, this.data.firstDataDate()));
  /** Bars: days up to ~3 months, weekly averages up to a year, monthly averages beyond. */
  protected readonly grain = computed<Grain>(() => grainFor(this.range().n));
  private readonly buckets = computed<Bucket[]>(() => bucketsOf(this.range().from, this.range().to, this.grain()));

  private readonly values = computed(() => this.dates().map((d) => this.info.value(d, this.key())));

  protected readonly avg = computed(() => {
    const v = this.values();
    const ds = this.dates();
    const logged = ds.map((d, i) => (this.finishedLogged(d) ? v[i] : null)).filter((x): x is number => x !== null);
    return logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : null;
  });

  /** Finished logged days: the only ones that count towards an average (today is still being eaten). */
  private finishedLogged(d: string): boolean {
    return this.data.isFinished(d) && this.data.isLogged(d);
  }

  protected readonly avgDays = computed(() => this.dates().filter((d) => this.finishedLogged(d)).length);

  protected readonly rangeText = computed(() => {
    if (this.tf() === 'all') return this.i18n.t('dash.allTime');
    const { from, to, n } = this.range();
    const o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: n > 300 ? 'numeric' : undefined };
    return `${this.i18n.date(from, o)} – ${this.i18n.date(to, o)}`.replace(/ р\./g, '');
  });

  protected readonly goal = this.todayGoal;
  protected readonly hasGoal = computed(() => !this.goal().off && this.goal().target !== null);
  protected readonly line = computed(() => (this.hasGoal() ? this.goal().target : null));
  protected readonly band = computed(() => {
    const g = this.goal();
    return this.hasGoal() && g.min !== null && g.max !== null && g.max > g.min ? { min: g.min, max: g.max } : null;
  });

  /** One value per bar: the mean of its finished logged days; only the daily view draws today (lighter, never averaged). */
  private readonly barData = computed(() =>
    this.buckets().map((b) => {
      const days = b.dates.filter((d) => this.finishedLogged(d));
      const key = this.key();
      let v = mean(days.map((d) => this.info.value(d, key)));
      let partial = false;
      if (v === null && this.grain() === 'day' && b.start === this.data.today && this.data.isLogged(b.start)) {
        v = this.info.value(b.start, key);
        partial = true;
      }
      return { bucket: b, v, n: days.length, partial };
    }),
  );

  protected readonly bars = computed<Point[]>(() => {
    const data = this.barData();
    const grain = this.grain();
    const at = new Map(
      labelIndices(data.length, data.length <= 7 ? 7 : 4).map((i) => {
        const d = data[i].bucket.start;
        const text =
          grain === 'month'
            ? this.i18n.date(d, { month: 'short', year: '2-digit' }).replace(/ р\./g, '')
            : data.length <= 7
              ? this.i18n.date(d, { weekday: 'short' })
              : this.i18n.date(d);
        return [i, text] as const;
      }),
    );
    return data.map((x, i) => ({ label: at.get(i) ?? '', value: x.v ?? 0, partial: x.partial }));
  });

  protected readonly gap = computed(() => {
    const n = this.buckets().length;
    return n > 120 ? 0 : n > 31 ? 1 : n > 7 ? 2 : 6;
  });

  protected readonly tip = computed(() => (i: number): string[] => {
    const x = this.barData()[i];
    const b = x.bucket;
    const grain = this.grain();
    const lines = [bucketTitle(this.i18n, b, grain)];
    const eaten = x.v === null ? '—' : this.info.fmt(x.v, this.key()) + ' ' + this.unit();
    lines.push(
      grain === 'day'
        ? `${this.i18n.t('dash.eaten')}${x.partial ? ' (' + this.i18n.t('dash.partialTag') + ')' : ''}: ${eaten}`
        : `${this.i18n.t('hist.avgDay')}: ${eaten} · ${this.i18n.t('hist.nDays', { n: x.n })}`,
    );
    const g = this.info.goal(this.key(), b.end);
    if (!g.off && g.target !== null) {
      const u = this.unit();
      if (g.upper) {
        lines.push(`${this.i18n.t('dash.ceiling')}: ${this.info.fmt(g.target, this.key())} ${u}`);
      } else {
        lines.push(`${this.i18n.t('dash.target')}: ${this.info.fmt(g.target, this.key())} ${u}`);
        if (g.min !== null && g.max !== null && g.max > g.min) {
          lines.push(`${this.i18n.t('dash.floor')} ${this.info.fmt(g.min, this.key())} · ${this.i18n.t('dash.ceiling')} ${this.info.fmt(g.max, this.key())}`);
        }
      }
    }
    return lines;
  });

  // ---------- today: top sources ----------

  protected readonly top = computed(() => {
    const key = this.key();
    return this.data
      .day(this.data.today)
      .entries.map((e) => ({
        id: e.id,
        name: this.data.entryName(e, this.i18n.lang()),
        emoji: e.quick ? '⚡' : foodEmoji(this.data.food(e.foodId)),
        v: this.info.entryValue(e, key) ?? 0,
      }))
      .filter((x) => x.v > 0)
      .sort((a, b) => b.v - a.v)
      .slice(0, 3);
  });

  // ---------- history ----------

  protected readonly history = computed(() => {
    const key = this.key();
    const goalOf = (d: string) => this.info.goal(key, d);
    const rows = this.dates()
      .map((date, i) => ({ date, v: this.values()[i] }))
      .filter((r) => this.finishedLogged(r.date))
      .reverse();
    const max = Math.max(...rows.map((r) => r.v), 1e-9);
    const shown = rows.slice(0, this.shown()).map((r) => {
      const t = goalOf(r.date).target;
      const goalOn = !goalOf(r.date).off && t;
      return {
        date: r.date,
        v: r.v,
        pct: goalOn ? (r.v / t!) * 100 : null,
        frac: goalOn ? Math.min(1, r.v / (t! * 1.25)) : r.v / max,
        wd: this.i18n.date(r.date, { weekday: 'short' }),
        day: Number(r.date.slice(8)),
      };
    });
    return { groups: groupByMonth(shown, (r) => r.date, this.i18n), total: rows.length, more: rows.length > this.shown() };
  });

  protected showMore() {
    this.shown.update((n) => n + PAGE);
  }

  protected setTf(t: Timeframe) {
    this.tf.set(t);
    this.shown.set(PAGE);
  }

  protected fmt(v: number): string {
    return this.info.fmt(v, this.key());
  }
}
