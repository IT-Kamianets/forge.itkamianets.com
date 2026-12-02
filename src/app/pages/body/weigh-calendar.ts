import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { METRIC_COLOR, tint } from '../../core/colors';
import { DataService, addDays, isoDate, weekday } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Icon } from '../../shared/icon';
import { WeightSheet } from './weight-sheet';

interface Cell {
  iso: string;
  day: number;
  kg: number | null;
  today: boolean;
  future: boolean;
}

/** Month calendar of weigh-ins: the weight of each weighed day; tap any past day to add or edit its weigh-in. */
@Component({
  selector: 'app-weigh-calendar',
  imports: [TPipe, Icon, WeightSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--w]': 'color', '[style.--w-soft]': 'soft' },
  template: `
    <div class="head">
      <button class="icon-btn" (click)="shift(-1)" [disabled]="!canBack()" [attr.aria-label]="'bd.cal.prev' | t">
        <app-icon name="left" [size]="18" />
      </button>
      <b class="month">{{ title() }}</b>
      <button class="icon-btn" (click)="shift(1)" [disabled]="!canForward()" [attr.aria-label]="'bd.cal.next' | t">
        <app-icon name="right" [size]="18" />
      </button>
    </div>
    <div class="wd">
      @for (w of weekdays(); track $index) {
        <span>{{ w }}</span>
      }
    </div>
    <div class="grid">
      @for (c of cells(); track $index) {
        @if (c) {
          <button
            class="cell"
            [class.has]="c.kg !== null"
            [class.today]="c.today"
            [disabled]="c.future"
            (click)="sheet.set(c.iso)"
            [attr.aria-label]="aria(c)"
          >
            <span class="d">{{ c.day }}</span>
            <span class="kg">{{ c.kg === null ? '' : i18n.num(c.kg, 1) }}</span>
          </button>
        } @else {
          <span></span>
        }
      }
    </div>
    <p class="sum muted small">
      @if (summary().count) {
        {{ 'bd.cal.summary' | t: { n: summary().count, avg: i18n.num(summary().avg!, 1) } }}
        @if (summary().trend; as tr) {
          · {{ 'bd.cal.trend' | t: { a: i18n.num(tr.from, 1), b: i18n.num(tr.to, 1) } }}
        }
      } @else {
        {{ 'bd.cal.none' | t }}
      }
    </p>
    @if (sheet(); as d) {
      <app-weight-sheet [initialDate]="d" (closed)="sheet.set(null)" />
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 6px;
    }
    .month {
      font-family: var(--display);
      font-stretch: 112%;
      font-size: 17px;
    }
    .icon-btn:disabled {
      opacity: 0.3;
    }
    .wd,
    .grid {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 4px;
    }
    .wd span {
      text-align: center;
      font-size: 12.5px;
      color: var(--ink-3);
      padding: 4px 0;
    }
    .cell {
      min-height: 48px;
      border: 0;
      border-radius: 12px;
      background: var(--surface-2);
      color: var(--ink);
      font: inherit;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1px;
      padding: 2px 0;
      cursor: pointer;
    }
    .cell.has {
      background: var(--w-soft);
    }
    .cell.today {
      box-shadow: inset 0 0 0 2px var(--ink);
    }
    .cell:disabled {
      background: transparent;
      color: var(--ink-3);
      cursor: default;
    }
    .d {
      font-size: 13px;
      font-weight: 600;
    }
    .kg {
      font-size: 11.5px;
      font-weight: 700;
      color: var(--w);
      min-height: 14px;
    }
    .sum {
      margin: 10px 2px 0;
    }
  `,
})
export class WeighCalendar {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly color = METRIC_COLOR.scale;
  protected readonly soft = tint(METRIC_COLOR.scale, 14);

  /** First day of the shown month. */
  protected readonly month = signal(this.data.today.slice(0, 8) + '01');
  /** Day whose weigh-in sheet is open. */
  protected readonly sheet = signal<string | null>(null);

  private readonly byDate = computed(() => new Map(this.data.weighIns().map((w) => [w.date, w.kg])));
  private readonly firstMonth = computed(() => {
    const first = this.data.weighIns()[0]?.date ?? this.data.today;
    return first.slice(0, 8) + '01';
  });

  protected readonly title = computed(() => {
    const s = this.i18n.date(this.month(), { month: 'long', year: 'numeric' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  });

  protected readonly weekdays = computed(() =>
    Array.from({ length: 7 }, (_, i) => this.i18n.date(addDays('2024-01-01', i), { weekday: 'short' })),
  );

  protected readonly cells = computed<(Cell | null)[]>(() => {
    const first = this.month();
    const today = this.data.today;
    const map = this.byDate();
    const out: (Cell | null)[] = Array(weekday(first)).fill(null);
    for (let d = first; d.slice(0, 7) === first.slice(0, 7); d = addDays(d, 1)) {
      out.push({ iso: d, day: +d.slice(8), kg: map.get(d) ?? null, today: d === today, future: d > today });
    }
    return out;
  });

  protected readonly summary = computed(() => {
    const m = this.month().slice(0, 7);
    const list = this.data.weighIns().filter((w) => w.date.startsWith(m));
    const tr = this.data.trend().filter((t) => t.date.startsWith(m));
    return {
      count: list.length,
      avg: list.length ? list.reduce((s, w) => s + w.kg, 0) / list.length : null,
      trend: tr.length > 1 ? { from: tr[0].kg, to: tr[tr.length - 1].kg } : null,
    };
  });

  protected readonly canBack = computed(() => this.month() > this.firstMonth());
  protected readonly canForward = computed(() => this.month() < this.data.today.slice(0, 8) + '01');

  protected shift(n: number) {
    const [y, m] = this.month().split('-').map(Number);
    this.month.set(isoDate(new Date(y, m - 1 + n, 1, 12)));
  }

  protected aria(c: Cell): string {
    const date = this.i18n.date(c.iso, { weekday: 'long', day: 'numeric', month: 'long' });
    return c.kg === null ? date : `${date}, ${this.i18n.num(c.kg, 1)} ${this.i18n.t('unit.kg')}`;
  }
}
