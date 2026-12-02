import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { addDays, daysBetween, isoDate, weekday } from '../core/data.service';
import { I18n, TPipe } from '../core/i18n.service';
import { Icon } from './icon';

const ROW_H = 58;
const LABEL_H = 30;
const BUFFER = 360;

interface Row {
  /** Monday of the week. */
  key: string;
  top: number;
  h: number;
  days: string[];
  /** ISO of the first of a month that starts inside this week. */
  first: string | null;
}

/**
 * Full-screen "jump to date" overlay for the food diary: weeks (Mon–Sun) from 3 years back to 1 year ahead,
 * windowed (only rows near the viewport exist), month label above the week holding the 1st, progress ring per day.
 * `<app-calendar-jump [date]="day()" [progress]="ratioOf" (picked)="go($event); open.set(false)" (closed)="open.set(false)" />`
 * `progress(date)` returns 0..1 (0 = no ring). The parent closes the overlay on `picked`. Covers the page above the bottom nav.
 */
@Component({
  selector: 'app-calendar-jump',
  imports: [Icon, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'onEscape($event)' },
  template: `
    <section class="overlay" role="dialog" [attr.aria-label]="'pick.goTo' | t">
      <div class="col">
        <header>
          <button class="icon-btn" (click)="closed.emit()" [attr.aria-label]="'pick.close' | t"><app-icon name="close" [size]="18" /></button>
          <h2>{{ heading() }}</h2>
        </header>
        <div class="wd" aria-hidden="true">
          @for (w of weekdays(); track $index) {
            <span>{{ w }}</span>
          }
        </div>
        <div #scroller class="scroll" (scroll)="onScroll()">
          <div class="space" [style.height.px]="totalH()">
            @for (r of visible(); track r.row.key) {
              <div class="week" [style.top.px]="r.row.top" [style.height.px]="r.row.h">
                @if (r.label) {
                  <div class="mlabel">{{ r.label }}</div>
                }
                <div class="days">
                  @for (d of r.days; track d.iso) {
                    <button
                      class="pill"
                      [class.sel]="d.iso === date()"
                      [class.today]="d.iso === today"
                      [class.prev]="d.dim"
                      [attr.aria-label]="d.aria"
                      [attr.aria-current]="d.iso === date() ? 'date' : null"
                      (click)="picked.emit(d.iso)"
                    >
                      @if (d.frac > 0) {
                        <svg viewBox="0 0 44 44" aria-hidden="true">
                          <circle cx="22" cy="22" r="19.5" class="trk" pathLength="100" />
                          <circle cx="22" cy="22" r="19.5" class="arc" pathLength="100" [attr.stroke-dasharray]="d.frac * 100 + ' 100'" />
                        </svg>
                      }
                      <span class="n">{{ d.day }}</span>
                      @if (d.note) {
                        <span class="note-bar" aria-hidden="true"></span>
                      }
                    </button>
                  }
                </div>
              </div>
            }
          </div>
        </div>
        <footer>
          <div class="fchips">
            <button class="chip" (click)="picked.emit(today)">{{ 'pick.today' | t }}</button>
            <button class="chip" (click)="picked.emit(yesterday)">{{ 'pick.yesterday' | t }}</button>
            <button class="chip" (click)="picked.emit(weekAgo)">{{ 'pick.daysAgo7' | t }}</button>
          </div>
          <div class="fleg muted small">
            <span><i class="leg-bar"></i>{{ 'pick.noteLegend' | t }}</span>
          </div>
        </footer>
      </div>
    </section>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0 0 calc(var(--nav-h) + env(safe-area-inset-bottom)) 0;
      z-index: 40;
      display: block;
    }
    .overlay {
      height: 100%;
      background: var(--bg);
      animation: fade 0.15s ease-out;
    }
    .col {
      height: 100%;
      max-width: 560px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
    }
    header {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: calc(env(safe-area-inset-top) + 10px) 16px 8px;
    }
    h2 {
      margin: 0;
      font-family: var(--display);
      font-stretch: 118%;
      font-size: 22px;
      font-weight: 800;
      letter-spacing: -0.01em;
    }
    .wd {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      text-align: center;
      padding: 4px 12px 6px;
      font-size: 12px;
      font-weight: 600;
      color: var(--ink-3);
      text-transform: uppercase;
      border-bottom: 1px solid var(--line);
    }
    .scroll {
      flex: 1;
      overflow-y: auto;
      overscroll-behavior: contain;
      position: relative;
    }
    .space {
      position: relative;
    }
    .week {
      position: absolute;
      left: 0;
      right: 0;
      padding: 0 12px;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
    }
    .mlabel {
      height: ${LABEL_H}px;
      padding: 8px 6px 0;
      font-family: var(--display);
      font-stretch: 118%;
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.04em;
      color: var(--ink-2);
    }
    .days {
      height: ${ROW_H}px;
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      align-items: center;
      justify-items: center;
    }
    .pill {
      position: relative;
      width: 44px;
      height: 44px;
      border: 0;
      padding: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--ink);
      display: grid;
      place-items: center;
      font-size: 16px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .pill svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      transform: rotate(-90deg);
    }
    .trk,
    .arc {
      fill: none;
      stroke-width: 2.5;
    }
    .trk {
      stroke: var(--track);
    }
    .arc {
      stroke: var(--kcal);
      stroke-linecap: round;
    }
    .n {
      position: relative;
    }
    .pill.prev {
      opacity: 0.5;
    }
    .pill.sel {
      background: var(--accent);
      color: var(--on-accent);
      font-weight: 750;
    }
    .pill.sel .trk {
      stroke: color-mix(in srgb, var(--on-accent) 25%, transparent);
    }
    .pill.sel .arc {
      stroke: var(--on-accent);
    }
    .pill.today::after {
      content: '';
      position: absolute;
      bottom: 6px;
      left: 50%;
      width: 4px;
      height: 4px;
      margin-left: -2px;
      border-radius: 50%;
      background: var(--kcal);
    }
    .pill.sel.today::after {
      background: var(--on-accent);
    }
    .note-bar {
      position: absolute;
      bottom: -5px;
      left: 50%;
      width: 14px;
      height: 2.5px;
      margin-left: -7px;
      border-radius: 2px;
      background: var(--ink-2);
    }
    footer {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 10px 16px 10px;
      border-top: 1px solid var(--line);
      background: var(--bg);
    }
    .fchips {
      display: flex;
      justify-content: center;
      gap: 8px;
    }
    .fleg {
      display: flex;
      align-items: center;
      justify-content: center;
      span {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
    }
    .leg-bar {
      display: inline-block;
      width: 14px;
      height: 2.5px;
      border-radius: 2px;
      background: var(--ink-2);
    }
    footer .chip {
      padding: 9px 16px;
      font-size: 14px;
    }
    @keyframes fade {
      from {
        opacity: 0;
      }
    }
  `,
})
export class CalendarJump {
  private readonly i18n = inject(I18n);
  private readonly destroyRef = inject(DestroyRef);

  /** Currently shown / selected day, ISO. */
  readonly date = input.required<string>();
  /** Fraction 0..1 for the ring of a day (0 = no ring). */
  readonly progress = input<(date: string) => number>(() => 0);
  /** Whether a day has a note written on it. */
  readonly hasNote = input<(date: string) => boolean>(() => false);
  readonly picked = output<string>();
  readonly closed = output<void>();

  protected onEscape(ev: Event) {
    if (ev.defaultPrevented) return;
    ev.preventDefault();
    this.closed.emit();
  }

  protected readonly today = isoDate(new Date());
  protected readonly yesterday = addDays(this.today, -1);
  protected readonly weekAgo = addDays(this.today, -7);

  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private readonly scrollTop = signal(0);
  private readonly vh = signal(800);
  private raf = 0;

  protected readonly weekdays = computed(() =>
    Array.from({ length: 7 }, (_, i) => this.i18n.date(addDays('2024-01-01', i), { weekday: 'short' })),
  );

  protected readonly heading = computed(() => {
    const iso = this.date();
    const off = daysBetween(this.today, iso);
    if (off === 0) return this.i18n.t('pick.today');
    if (off === -1) return this.i18n.t('pick.yesterday');
    if (off === 1) return this.i18n.t('pick.tomorrow');
    const sameYear = iso.slice(0, 4) === this.today.slice(0, 4);
    return this.i18n.date(iso, { weekday: 'short', day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
  });

  /** 3 years back … 1 year ahead (widened to include the shown date). */
  private readonly rows = computed<Row[]>(() => {
    const d = this.date();
    const t = new Date();
    const lo = isoDate(new Date(t.getFullYear() - 3, t.getMonth(), t.getDate(), 12));
    const hi = isoDate(new Date(t.getFullYear() + 1, t.getMonth(), t.getDate(), 12));
    const from = addDays(d < lo ? d : lo, -weekday(d < lo ? d : lo));
    const toRaw = d > hi ? d : hi;
    const to = addDays(toRaw, -weekday(toRaw));
    const out: Row[] = [];
    let top = 0;
    const cur = new Date(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10), 12);
    const end = new Date(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10), 12).getTime();
    while (cur.getTime() <= end) {
      const days: string[] = [];
      let first: string | null = null;
      for (let k = 0; k < 7; k++) {
        const iso = isoDate(cur);
        if (cur.getDate() === 1) first = iso;
        days.push(iso);
        cur.setDate(cur.getDate() + 1);
      }
      const h = ROW_H + (first ? LABEL_H : 0);
      out.push({ key: days[0], top, h, days, first });
      top += h;
    }
    return out;
  });

  protected readonly totalH = computed(() => {
    const r = this.rows();
    const last = r[r.length - 1];
    return last ? last.top + last.h : 0;
  });

  /** Index window of rows near the viewport; only changes when a row enters or leaves. */
  private readonly span = computed(
    () => {
      const rows = this.rows();
      const a = this.scrollTop() - BUFFER;
      const b = this.scrollTop() + this.vh() + BUFFER;
      let lo = 0;
      let hi = rows.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (rows[mid].top + rows[mid].h < a) lo = mid + 1;
        else hi = mid;
      }
      let end = lo;
      while (end < rows.length - 1 && rows[end].top <= b) end++;
      return [lo, end] as const;
    },
    { equal: (x, y) => x[0] === y[0] && x[1] === y[1] },
  );

  protected readonly visible = computed(() => {
    const [a, b] = this.span();
    const fn = this.progress();
    const noteFn = this.hasNote();
    const noteTag = this.i18n.t('pick.noteLegend');
    return this.rows()
      .slice(a, b + 1)
      .map((row) => {
        const labelMonth = row.first ? row.first.slice(0, 7) : '';
        let label = '';
        if (row.first) {
          const long = this.i18n.date(row.first, { month: 'long' });
          const m = long.charAt(0).toUpperCase() + long.slice(1);
          label = row.first.slice(0, 4) === this.today.slice(0, 4) ? m : `${m} ${row.first.slice(0, 4)}`;
        }
        return {
          row,
          label,
          days: row.days.map((iso) => {
            const note = !!noteFn(iso);
            const baseAria = this.i18n.date(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
            return {
              iso,
              day: +iso.slice(8),
              frac: Math.max(0, Math.min(1, fn(iso) || 0)),
              note,
              dim: !!labelMonth && iso.slice(0, 7) < labelMonth,
              aria: note ? `${baseAria}, ${noteTag}` : baseAria,
            };
          }),
        };
      });
  });

  constructor() {
    afterNextRender(() => {
      const el = this.scroller().nativeElement;
      this.vh.set(el.clientHeight || 600);
      this.centre();
      const ro = new ResizeObserver(() => this.vh.set(el.clientHeight || 600));
      ro.observe(el);
      this.destroyRef.onDestroy(() => {
        ro.disconnect();
        cancelAnimationFrame(this.raf);
      });
    });
  }

  /** Scroll so that the week of the selected date sits in the middle. */
  private centre() {
    const el = this.scroller().nativeElement;
    const monday = addDays(this.date(), -weekday(this.date()));
    const row = this.rows().find((r) => r.key === monday);
    if (!row) return;
    const pillMid = row.top + row.h - ROW_H / 2;
    const top = Math.max(0, Math.min(this.totalH() - el.clientHeight, pillMid - el.clientHeight / 2));
    el.scrollTop = top;
    this.scrollTop.set(top);
  }

  protected onScroll() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.scrollTop.set(this.scroller().nativeElement.scrollTop);
    });
  }
}
