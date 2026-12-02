import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, model, viewChild } from '@angular/core';
import { addDays, isoDate } from '../../core/data.service';
import { METRIC_COLOR, tint } from '../../core/colors';
import { I18n, TPipe } from '../../core/i18n.service';
import { Icon } from '../../shared/icon';
import { Spark } from '../../shared/spark';
import { Timeframe } from '../../shared/timeframe';

/** Helpers and small components shared by the body pages (weight, expenditure, measurements, photos). */

/** Decimal with comma or dot; null when not a number. */
export function parseDec(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Number as it is typed into a field (decimal comma in Ukrainian). */
export function fieldNum(v: number, lang: string, digits = 2): string {
  return String(+v.toFixed(digits)).replace('.', lang === 'uk' ? ',' : '.');
}

export function mean(a: number[]): number | null {
  return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
}

/** First day of a timeframe window (the window always ends today). */
export function windowStart(today: string, tf: Timeframe, first: string): string {
  return tf === 'all' ? first : addDays(today, -(tf - 1));
}

/** "+0,4" / "−0,4" / "0,0" with a real minus sign. */
export function signed(i18n: I18n, v: number, digits = 1): string {
  if (Math.abs(v) < 0.5 * 10 ** -digits) return i18n.num(0, digits);
  return (v > 0 ? '+' : '−') + i18n.num(Math.abs(v), digits);
}

/** Direction arrow in neutral ink. */
export function arrow(v: number, eps: number): string {
  return v > eps ? '↑' : v < -eps ? '↓' : '→';
}

/** "1 груд. – 7 груд. 2026" */
export function rangeText(i18n: I18n, a: string, b: string): string {
  const y = (iso: string) => iso.slice(0, 4);
  const left = i18n.date(a, y(a) === y(b) ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
  const right = i18n.date(b, { day: 'numeric', month: 'short', year: 'numeric' });
  return `${left} – ${right}`.replace(/ р\./g, '');
}

export const todayIso = () => isoDate(new Date());

/** Identity colours of the body and energy metrics, and the translucent tint of one (icon tiles, chips). */
export { METRIC_COLOR, tint };

/** Shared look of the body pages. */
export const BODY_STYLES = `
  :host { display: block; }
  .stats { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; }
  .stats .r { text-align: right; }
  .stats .big { line-height: 1.05; }
  .range { margin-top: 2px; }
  .legend { display: flex; gap: 14px; flex-wrap: wrap; margin-top: 10px; align-items: center; }
  .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .legend i { width: 14px; height: 3px; border-radius: 2px; display: inline-block; }
  .legend i.d { width: 8px; height: 8px; border-radius: 50%; }
  .mkl { display: inline-flex; align-items: center; gap: 6px; }
  .ic { width: 30px; height: 30px; border-radius: 9px; display: inline-grid; place-items: center; flex: none; }
  .sec { margin-top: 24px; }
  .sec-title { margin: 0 0 8px 2px; font-size: 17px; font-weight: 750; font-family: var(--display); font-stretch: 118%; letter-spacing: -0.01em; display: flex; align-items: center; gap: 8px; }
  .tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .tile { background: var(--surface); border-radius: var(--radius); box-shadow: var(--shadow); padding: 14px; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .tile .tv { font-size: 22px; font-weight: 750; font-variant-numeric: tabular-nums; letter-spacing: -0.01em; }
  .tile .tv .unit { font-size: 13px; font-weight: 500; color: var(--ink-3); margin-left: 3px; }
  .rows { padding: 2px 14px; }
  .link-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 13px 0; color: inherit; text-decoration: none; border-bottom: 1px solid var(--line); background: none; border-left: 0; border-right: 0; border-top: 0; width: 100%; text-align: left; font-size: 15px; }
  .link-row:last-child { border-bottom: 0; }
  .link-row > span { display: inline-flex; align-items: center; gap: 10px; }
  .month { margin: 18px 2px 6px; font-size: 13px; font-weight: 650; color: var(--ink-3); text-transform: capitalize; letter-spacing: 0.01em; }
  .month:first-child { margin-top: 0; }
  .hist { padding: 0 14px; }
  .hrow { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 11px 0; border-bottom: 1px solid var(--line); width: 100%; background: none; border-left: 0; border-right: 0; border-top: 0; text-align: left; color: inherit; font-size: 15px; }
  .hrow:last-child { border-bottom: 0; }
  button.hrow { cursor: pointer; }
  .hrow .d { color: var(--ink-2); font-size: 14px; }
  .hrow .v { font-weight: 650; font-variant-numeric: tabular-nums; }
  .hrow .dv { color: var(--ink-3); font-size: 13px; min-width: 56px; text-align: right; font-variant-numeric: tabular-nums; }
  .empty-note { padding: 18px 4px; text-align: center; }
  .head-gap { margin-bottom: 12px; }
  .sheet-btns { display: grid; gap: 8px; margin-top: 6px; }
  .err { color: var(--ink-2); font-size: 13px; margin: 0 0 10px; }
`;

/** ‹ date › with a tap-to-pick native date field; no dates after `max`. */
@Component({
  selector: 'app-date-stepper',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ds">
      <button type="button" class="icon-btn" (click)="shift(-1)" [disabled]="!!min() && value() <= min()!" aria-label="‹"><app-icon name="left" [size]="18" /></button>
      <label class="lbl" (click)="open($event)">
        <span>{{ label() }}</span>
        <input #inp type="date" [value]="value()" [max]="max()" [min]="min() ?? ''" (change)="pick($event)" tabindex="-1" aria-hidden="true" />
      </label>
      <button type="button" class="icon-btn" (click)="shift(1)" [disabled]="value() >= max()" aria-label="›"><app-icon name="right" [size]="18" /></button>
    </div>
  `,
  styles: `
    :host { display: block; margin-bottom: 14px; }
    .ds { display: flex; align-items: center; gap: 10px; }
    .lbl { position: relative; flex: 1; text-align: center; font-weight: 650; padding: 10px 6px; border-radius: var(--radius-s); background: var(--surface-2); cursor: pointer; }
    input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; border: 0; padding: 0; cursor: pointer; }
    .icon-btn:disabled { opacity: 0.35; }
  `,
})
export class DateStepper {
  private readonly i18n = inject(I18n);
  private readonly inp = viewChild<ElementRef<HTMLInputElement>>('inp');
  readonly value = model.required<string>();
  readonly max = input(todayIso());
  readonly min = input<string | null>(null);

  protected readonly label = computed(() => {
    const s = this.i18n.date(this.value(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  });

  protected shift(n: number) {
    const d = addDays(this.value(), n);
    if (d > this.max()) return;
    const mn = this.min();
    if (mn && d < mn) return;
    this.value.set(d);
  }

  protected pick(ev: Event) {
    const v = (ev.target as HTMLInputElement).value;
    if (!v) return;
    this.value.set(v > this.max() ? this.max() : v);
  }

  protected open(ev: Event) {
    ev.preventDefault();
    try {
      this.inp()?.nativeElement.showPicker?.();
    } catch {}
  }
}

export interface ChangeRow {
  days: number;
  /** Row title when it is not "n days" (e.g. "All time"). */
  label?: string;
  /** Text shown on the right ("−0,3 kg"); '—' when unknown. */
  text: string;
  /** Raw value for the arrow; null = unknown. */
  value: number | null;
  /** Differences smaller than this show a flat arrow. */
  eps: number;
  spark: number[];
}

/** "3 / 7 / 14 / 30 / 90 days / all time" rows: change, mini sparkline and a neutral arrow. */
@Component({
  selector: 'app-change-rows',
  imports: [Spark, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card list">
      @for (r of rows(); track $index) {
        <div class="cr">
          <span class="d">{{ r.label ?? ('bd.nDays' | t: { n: r.days }) }}</span>
          <app-spark class="sp" [values]="r.spark" [color]="color()" [area]="false" />
          <b class="v num">
            {{ r.text }}
            @if (r.value !== null) {
              <i class="ar">{{ arrowOf(r) }}</i>
            }
          </b>
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .list { padding: 2px 14px; }
    .cr { display: grid; grid-template-columns: 72px 1fr auto; align-items: center; gap: 14px; padding: 9px 0; border-bottom: 1px solid var(--line); }
    .cr:last-child { border-bottom: 0; }
    .d { color: var(--ink-2); font-size: 14px; }
    .sp { height: 28px; }
    .v { font-size: 15px; font-weight: 650; text-align: right; white-space: nowrap; min-width: 92px; }
    .ar { font-style: normal; margin-left: 4px; color: var(--ink-2); }
  `,
})
export class ChangeRows {
  readonly rows = input.required<ChangeRow[]>();
  /** Colour of the sparklines: the metric they show. */
  readonly color = input('var(--ink-2)');
  protected arrowOf(r: ChangeRow) {
    return arrow(r.value ?? 0, r.eps);
  }
}
