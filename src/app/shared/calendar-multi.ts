import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { addDays, daysBetween, isoDate, weekday } from '../core/data.service';
import { I18n, TPipe } from '../core/i18n.service';
import { Icon } from './icon';
import { monthLabel } from './month-groups';
import { Sheet } from './sheet';

interface Cell {
  iso: string;
  day: number;
  off: boolean;
}

/**
 * Month grid (Monday first) to pick several dates: tap toggles a day, press-and-drag selects the range
 * between the drag start and the current day. Lives in a tall sheet.
 * `<app-calendar-multi [selected]="[]" [minDate]="today" (picked)="copyTo($event)" (closed)="close()" />`
 * `picked` emits the selected ISO dates, sorted. The button reads "Select N dates" (localised plural).
 */
@Component({
  selector: 'app-calendar-multi',
  imports: [Sheet, Icon, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-sheet [tall]="true" [title]="title() || ('pick.selectDates' | t)" (closed)="closed.emit()">
      <div class="wrap">
        <div class="nav">
          <button class="icon-btn" [disabled]="!canPrev()" (click)="shift(-1)" [attr.aria-label]="'pick.prevMonth' | t">
            <app-icon name="left" [size]="18" />
          </button>
          <div class="month">{{ label() }}</div>
          <button class="icon-btn" [disabled]="!canNext()" (click)="shift(1)" [attr.aria-label]="'pick.nextMonth' | t">
            <app-icon name="right" [size]="18" />
          </button>
        </div>
        <div class="wd" aria-hidden="true">
          @for (w of weekdays(); track $index) {
            <span>{{ w }}</span>
          }
        </div>
        <div
          class="grid"
          role="grid"
          (pointerdown)="down($event)"
          (pointermove)="move($event)"
          (pointerup)="up($event)"
          (pointercancel)="cancel($event)"
        >
          @for (c of cells(); track c.iso) {
            @if (c.off) {
              <span class="cell blank"></span>
            } @else {
              <button
                class="cell"
                role="gridcell"
                [attr.data-iso]="c.iso"
                [attr.aria-selected]="shown().has(c.iso)"
                [class.sel]="shown().has(c.iso)"
                [class.today]="c.iso === today"
                [disabled]="disabled(c.iso)"
                (click)="$event.detail === 0 && toggle(c.iso)"
              >
                {{ c.day }}
              </button>
            }
          }
        </div>
        <div class="foot">
          <button class="btn primary block" [disabled]="!count()" (click)="picked.emit(sorted())">{{ buttonText() }}</button>
        </div>
      </div>
    </app-sheet>
  `,
  styles: `
    .wrap {
      display: flex;
      flex-direction: column;
      min-height: 100%;
    }
    .nav {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 10px;
    }
    .nav .icon-btn:disabled {
      opacity: 0.35;
    }
    .month {
      font-family: var(--display);
      font-stretch: 118%;
      font-weight: 750;
      font-size: 18px;
      text-transform: capitalize;
    }
    .wd {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      text-align: center;
      font-size: 12px;
      color: var(--ink-3);
      margin-bottom: 6px;
      text-transform: uppercase;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 4px 2px;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
    }
    .cell {
      height: 48px;
      border: 0;
      border-radius: 14px;
      background: transparent;
      color: var(--ink);
      font-size: 16px;
      font-weight: 550;
      font-variant-numeric: tabular-nums;
      padding: 0;
      position: relative;
    }
    .cell.blank {
      pointer-events: none;
    }
    .cell:disabled {
      color: var(--ink-3);
      opacity: 0.4;
    }
    .cell.today {
      box-shadow: inset 0 0 0 1.5px var(--ink-3);
    }
    .cell.sel {
      background: var(--accent);
      color: var(--on-accent);
      box-shadow: none;
      font-weight: 700;
    }
    .cell.sel.today::after {
      content: '';
      position: absolute;
      bottom: 7px;
      left: 50%;
      width: 4px;
      height: 4px;
      margin-left: -2px;
      border-radius: 50%;
      background: var(--on-accent);
    }
    .foot {
      position: sticky;
      bottom: 0;
      margin-top: auto;
      padding: 14px 0 4px;
      background: linear-gradient(to bottom, transparent, var(--bg) 14px);
    }
  `,
})
export class MultiDateCalendar {
  private readonly i18n = inject(I18n);

  /** Initially selected ISO dates. */
  readonly selected = input<string[]>([]);
  readonly minDate = input<string | undefined>();
  readonly maxDate = input<string | undefined>();
  readonly title = input('');
  readonly picked = output<string[]>();
  readonly closed = output<void>();

  protected readonly today = isoDate(new Date());

  /** Committed selection (starts from the `selected` input on first use). */
  private readonly base = signal<Set<string> | null>(null);
  /** Selection including the range being dragged. */
  private readonly preview = signal<Set<string> | null>(null);
  /** First day of the visible month. */
  private readonly month = signal<string | null>(null);

  private drag: { start: string; base: Set<string>; moved: boolean; id: number } | null = null;

  private readonly committed = computed(() => this.base() ?? new Set(this.selected()));
  protected readonly shown = computed(() => this.preview() ?? this.committed());
  protected readonly count = computed(() => this.shown().size);
  protected readonly sorted = computed(() => [...this.committed()].sort());

  private readonly first = computed(() => {
    const m = this.month();
    if (m) return m;
    const last = this.sorted().at(-1) ?? this.today;
    return last.slice(0, 8) + '01';
  });

  protected readonly label = computed(() => monthLabel(this.i18n, this.first()));

  protected readonly weekdays = computed(() =>
    Array.from({ length: 7 }, (_, i) => this.i18n.date(addDays('2024-01-01', i), { weekday: 'short' })),
  );

  protected readonly cells = computed<Cell[]>(() => {
    const first = this.first();
    const lead = weekday(first);
    const y = +first.slice(0, 4);
    const m = +first.slice(5, 7);
    const days = new Date(y, m, 0).getDate();
    const out: Cell[] = [];
    for (let i = 0; i < lead; i++) out.push({ iso: `b${i}`, day: 0, off: true });
    for (let d = 1; d <= days; d++) out.push({ iso: first.slice(0, 8) + String(d).padStart(2, '0'), day: d, off: false });
    while (out.length % 7) out.push({ iso: `e${out.length}`, day: 0, off: true });
    return out;
  });

  protected readonly canPrev = computed(() => {
    const min = this.minDate();
    return !min || min.slice(0, 7) < this.first().slice(0, 7);
  });
  protected readonly canNext = computed(() => {
    const max = this.maxDate();
    return !max || max.slice(0, 7) > this.first().slice(0, 7);
  });

  protected readonly buttonText = computed(() => {
    const n = this.count();
    const form = n === 0 ? 'zero' : new Intl.PluralRules(this.i18n.locale()).select(n);
    return this.i18n.t('pick.btnDates.' + form, { n });
  });

  protected disabled(iso: string): boolean {
    const min = this.minDate();
    const max = this.maxDate();
    return (!!min && iso < min) || (!!max && iso > max);
  }

  protected shift(by: number) {
    const f = this.first();
    const d = new Date(+f.slice(0, 4), +f.slice(5, 7) - 1 + by, 1, 12);
    this.month.set(isoDate(d));
  }

  protected toggle(iso: string) {
    if (this.disabled(iso)) return;
    const next = new Set(this.committed());
    if (!next.delete(iso)) next.add(iso);
    this.base.set(next);
    this.buzz();
  }

  // ---- pointer selection (tap = toggle, drag = range) ----

  private isoAt(x: number, y: number): string | null {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const iso = el?.closest?.('[data-iso]')?.getAttribute('data-iso');
    return iso && !this.disabled(iso) ? iso : null;
  }

  protected down(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const iso = this.isoAt(e.clientX, e.clientY);
    if (!iso) return;
    this.drag = { start: iso, base: new Set(this.committed()), moved: false, id: e.pointerId };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
  }

  protected move(e: PointerEvent) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const iso = this.isoAt(e.clientX, e.clientY);
    if (!iso) return;
    if (!d.moved && iso === d.start) return;
    d.moved = true;
    const a = d.start < iso ? d.start : iso;
    const b = d.start < iso ? iso : d.start;
    const next = new Set(d.base);
    for (let n = daysBetween(a, b), i = 0; i <= n; i++) {
      const day = addDays(a, i);
      if (!this.disabled(day)) next.add(day);
    }
    if (next.size !== this.preview()?.size) this.buzz();
    this.preview.set(next);
  }

  protected up(e: PointerEvent) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    const el = e.currentTarget as HTMLElement;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    if (d.moved) {
      this.base.set(this.preview() ?? d.base);
      this.preview.set(null);
    } else {
      this.toggle(d.start);
    }
  }

  protected cancel(e: PointerEvent) {
    if (this.drag?.id === e.pointerId) {
      this.drag = null;
      this.preview.set(null);
    }
  }

  private buzz() {
    navigator.vibrate?.(5);
  }
}
