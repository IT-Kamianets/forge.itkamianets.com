import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

export interface Point {
  label: string;
  value: number;
  /** An unfinished day ("today so far"): drawn lighter, never part of an average. */
  partial?: boolean;
}

const W = 320;
const PAD_L = 34;
const PAD_R = 8;
const PAD_T = 10;

function niceRange(values: number[], minSpan: number): [number, number] {
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi - lo < minSpan) {
    const mid = (hi + lo) / 2;
    lo = mid - minSpan / 2;
    hi = mid + minSpan / 2;
  }
  const pad = (hi - lo) * 0.1;
  return [lo - pad, hi + pad];
}

/**
 * Line chart: a smooth trend line, optional raw dots (e.g. scale weight)
 * and a crosshair tooltip on hover/touch.
 */
@Component({
  selector: 'app-line-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap">
      <svg
        [attr.viewBox]="'0 0 ' + W + ' ' + height()"
        (pointermove)="move($event)"
        (pointerleave)="hover.set(null)"
        role="img"
        [attr.aria-label]="ariaLabel()"
      >
        @for (g of grid(); track g.y) {
          <line [attr.x1]="PAD_L" [attr.x2]="W - PAD_R" [attr.y1]="g.y" [attr.y2]="g.y" class="grid" />
        }
        @if (area()) {
          <path [attr.d]="areaPath()" [style.fill]="fill()" />
        }
        <path [attr.d]="linePath()" class="line" [style.stroke]="color()" />
        @for (d of dotXY(); track $index) {
          <circle [attr.cx]="d.x" [attr.cy]="d.y" r="2.2" class="dot" [style.fill]="color()" />
        }
        @if (hover(); as h) {
          <line [attr.x1]="h.x" [attr.x2]="h.x" [attr.y1]="PAD_T" [attr.y2]="plotBottom()" class="cross" />
          <circle [attr.cx]="h.x" [attr.cy]="h.y" r="4.5" class="hot" [style.fill]="color()" />
        }
      </svg>
      @for (g of grid(); track g.y) {
        <span class="ylab" [style.top.%]="(g.y / height()) * 100">{{ g.label }}</span>
      }
      @if (hover(); as h) {
        <div class="tip" [style.left.%]="(h.x / W) * 100">
          <b>{{ h.value }}</b>
          <span>{{ h.label }}</span>
        </div>
      }
      <div class="xlabs">
        <span>{{ series()[0]?.label }}</span>
        <span>{{ series().at(-1)?.label }}</span>
      </div>
    </div>
  `,
  styles: `
    .wrap {
      position: relative;
      user-select: none;
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
      overflow: visible;
      touch-action: pan-y;
    }
    .grid {
      stroke: var(--line);
      stroke-width: 1;
      vector-effect: non-scaling-stroke;
    }
    .line {
      fill: none;
      stroke-width: 2;
      vector-effect: non-scaling-stroke;
      stroke-linejoin: round;
      stroke-linecap: round;
    }
    .dot {
      opacity: 0.35;
    }
    .hot {
      stroke: var(--surface);
      stroke-width: 2;
    }
    .cross {
      stroke: var(--ink-3);
      stroke-width: 1;
      stroke-dasharray: 3 3;
      vector-effect: non-scaling-stroke;
    }
    .ylab {
      position: absolute;
      left: 0;
      transform: translateY(-50%);
      font-size: 12.5px;
      color: var(--ink-3);
      font-variant-numeric: tabular-nums;
    }
    .xlabs {
      display: flex;
      justify-content: space-between;
      padding-left: 34px;
      margin-top: 6px;
      font-size: 12.5px;
      color: var(--ink-3);
    }
    .tip {
      position: absolute;
      top: -6px;
      transform: translate(-50%, -100%);
      background: var(--ink);
      color: var(--bg);
      border-radius: 8px;
      padding: 4px 8px;
      font-size: 12px;
      white-space: nowrap;
      pointer-events: none;
      display: flex;
      gap: 6px;
    }
  `,
})
export class LineChart {
  protected readonly W = W;
  protected readonly PAD_L = PAD_L;
  protected readonly PAD_R = PAD_R;
  protected readonly PAD_T = PAD_T;

  readonly series = input.required<Point[]>();
  readonly dots = input<(number | null)[]>([]);
  readonly color = input('var(--weight)');
  readonly fill = input('var(--weight-fill)');
  readonly area = input(true);
  readonly height = input(150);
  readonly minSpan = input(1);
  readonly digits = input(1);
  readonly unit = input('');
  readonly ariaLabel = input('');

  protected readonly hover = signal<{ x: number; y: number; value: string; label: string } | null>(null);
  protected readonly plotBottom = computed(() => this.height() - 6);

  private readonly range = computed(() => {
    const vals = [...this.series().map((p) => p.value), ...(this.dots().filter((d) => d !== null) as number[])];
    return niceRange(vals.length ? vals : [0, 1], this.minSpan());
  });

  private x(i: number): number {
    const n = Math.max(1, this.series().length - 1);
    return PAD_L + (i / n) * (W - PAD_L - PAD_R);
  }

  private y(v: number): number {
    const [lo, hi] = this.range();
    return PAD_T + (1 - (v - lo) / (hi - lo)) * (this.plotBottom() - PAD_T);
  }

  protected readonly linePath = computed(() =>
    this.series()
      .map((p, i) => `${i ? 'L' : 'M'}${this.x(i).toFixed(1)},${this.y(p.value).toFixed(1)}`)
      .join(''),
  );

  protected readonly areaPath = computed(() => {
    const s = this.series();
    if (!s.length) return '';
    return `${this.linePath()}L${this.x(s.length - 1)},${this.plotBottom()}L${this.x(0)},${this.plotBottom()}Z`;
  });

  protected readonly dotXY = computed(() =>
    this.dots()
      .map((d, i) => (d === null ? null : { x: this.x(i), y: this.y(d) }))
      .filter((d): d is { x: number; y: number } => d !== null),
  );

  protected readonly grid = computed(() => {
    const [lo, hi] = this.range();
    const steps = 3;
    return Array.from({ length: steps }, (_, k) => {
      const v = lo + ((hi - lo) * (k + 0.5)) / steps;
      return { y: this.y(v), label: v.toFixed(this.digits() === 0 ? 0 : 1) };
    });
  });

  protected move(ev: PointerEvent) {
    const svg = ev.currentTarget as SVGSVGElement;
    const rect = svg.getBoundingClientRect();
    const px = ((ev.clientX - rect.left) / rect.width) * W;
    const s = this.series();
    const n = Math.max(1, s.length - 1);
    const i = Math.round(((px - PAD_L) / (W - PAD_L - PAD_R)) * n);
    const k = Math.max(0, Math.min(s.length - 1, i));
    const p = s[k];
    if (!p) return;
    this.hover.set({ x: this.x(k), y: this.y(p.value), value: p.value.toFixed(this.digits()) + this.unit(), label: p.label });
  }
}

/**
 * Vertical bars with an optional target line, optimal-range band and a tooltip.
 * Tap or drag across the bars to select one (the selection stays; tap the selected bar again to clear),
 * a mouse also previews on hover. `tip` returns the tooltip lines of a bar (default: value + unit).
 * Bars without a label get none; labels are placed by position so they can be sparse.
 */
@Component({
  selector: 'app-bar-chart',
  host: { '[style.--band-color]': 'color()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="plot"
      [style.height.px]="height()"
      (pointerdown)="down($event)"
      (pointermove)="drag($event)"
      (pointerup)="up($event)"
      (pointerleave)="leave($event)"
      (pointercancel)="leave($event)"
      role="img"
      [attr.aria-label]="ariaLabel()"
    >
      @if (band(); as b) {
        <div class="band" [style.bottom.%]="b.bottom" [style.height.%]="b.height"></div>
      }
      @if (target() !== null) {
        <div class="target" [style.bottom.%]="(target()! / max()) * 100"></div>
      }
      <div class="bars" [style.gap.px]="gap()">
        @for (b of series(); track $index) {
          <div class="col" [class.on]="shown() === $index" [class.dim]="shown() !== null && shown() !== $index" [class.partial]="b.partial">
            <span class="fill" [class.thin]="gap() < 3" [style.height.%]="(b.value / max()) * 100" [style.background]="color()"></span>
          </div>
        }
      </div>
      @if (shown() !== null) {
        <div class="tip" [class.l]="edge() === 'l'" [class.r]="edge() === 'r'" [style.left.%]="((shown()! + 0.5) / series().length) * 100">
          @for (line of tipLines(); track $index) {
            <span [class.first]="$first">{{ line }}</span>
          }
        </div>
      }
    </div>
    <div class="labels">
      @for (l of labelList(); track l.i) {
        <span [class.strong]="l.i === series().length - 1" [style.left.%]="((l.i + 0.5) / series().length) * 100" [class.l]="l.i < 1" [class.r]="l.i > series().length - 2 && l.i > 0">{{ l.text }}</span>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      user-select: none;
    }
    .plot {
      position: relative;
      touch-action: pan-y;
    }
    .bars {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: flex-end;
    }
    .col {
      position: relative;
      flex: 1;
      min-width: 0;
      height: 100%;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      transition: opacity 0.12s;
    }
    .col.dim {
      opacity: 0.5;
    }
    .col.partial .fill {
      opacity: 0.45;
    }
    .fill {
      width: 100%;
      max-width: 26px;
      border-radius: 4px 4px 2px 2px;
      transition: height 0.3s;
      min-height: 0;
    }
    .fill.thin {
      border-radius: 1px 1px 0 0;
    }
    .band {
      position: absolute;
      left: 0;
      right: 0;
      background: color-mix(in srgb, var(--band-color, var(--carbs)) 18%, transparent);
      pointer-events: none;
    }
    .target {
      position: absolute;
      left: 0;
      right: 0;
      border-top: 1.5px dashed var(--ink-3);
      z-index: 1;
      pointer-events: none;
    }
    .tip {
      position: absolute;
      bottom: calc(100% + 6px);
      transform: translateX(-50%);
      background: var(--ink);
      color: var(--bg);
      font-size: 12.5px;
      line-height: 1.35;
      border-radius: 8px;
      padding: 4px 8px;
      white-space: nowrap;
      z-index: 3;
      display: flex;
      flex-direction: column;
      pointer-events: none;
      span.first {
        font-weight: 650;
      }
    }
    .tip.l {
      left: 0 !important;
      transform: none;
    }
    .tip.r {
      left: auto !important;
      right: 0;
      transform: none;
    }
    .labels {
      position: relative;
      height: 18px;
      margin-top: 6px;
      span {
        position: absolute;
        top: 0;
        transform: translateX(-50%);
        font-size: 12.5px;
        color: var(--ink-3);
        white-space: nowrap;
      }
      span.l {
        transform: none;
        left: 0 !important;
      }
      span.r {
        transform: none;
        left: auto !important;
        right: 0;
      }
      .strong {
        color: var(--ink);
        font-weight: 650;
      }
    }
  `,
})
export class BarChart {
  readonly series = input.required<Point[]>();
  readonly target = input<number | null>(null);
  readonly color = input('var(--kcal)');
  readonly height = input(110);
  readonly unit = input('');
  readonly rangeMin = input<number | null>(null);
  readonly rangeMax = input<number | null>(null);
  readonly gap = input(6);
  readonly ariaLabel = input('');
  /** Tooltip lines of bar `i`; null = "value unit". */
  readonly tip = input<((i: number) => string[]) | null>(null);

  protected readonly active = signal<number | null>(null);
  private readonly hover = signal<number | null>(null);
  protected readonly shown = computed(() => {
    const n = this.series().length;
    const v = this.active() ?? this.hover();
    return v !== null && v < n ? v : null;
  });

  protected readonly max = computed(
    () => Math.max(...this.series().map((b) => b.value), this.target() ?? 0, Math.min(this.rangeMax() ?? 0, (this.target() ?? 0) * 2)) * 1.12 || 1,
  );
  protected readonly band = computed(() => {
    const lo = this.rangeMin();
    const hi = this.rangeMax();
    if (lo === null || hi === null) return null;
    const bottom = (lo / this.max()) * 100;
    return { bottom, height: Math.min(100, (hi / this.max()) * 100) - bottom };
  });

  protected readonly labelList = computed(() =>
    this.series()
      .map((b, i) => ({ text: b.label, i }))
      .filter((l) => l.text),
  );

  protected readonly edge = computed(() => {
    const i = this.shown();
    const n = this.series().length;
    if (i === null || n < 4) return '';
    return i / n < 0.14 ? 'l' : i / n > 0.86 ? 'r' : '';
  });

  protected readonly tipLines = computed(() => {
    const i = this.shown();
    if (i === null) return [];
    const fn = this.tip();
    return fn ? fn(i) : [this.series()[i].value.toLocaleString() + this.unit()];
  });

  private pressed = false;
  private moved = false;
  private before: number | null = null;

  private at(ev: PointerEvent): number {
    const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    const n = this.series().length;
    return Math.max(0, Math.min(n - 1, Math.floor(((ev.clientX - rect.left) / Math.max(1, rect.width)) * n)));
  }

  protected down(ev: PointerEvent) {
    this.pressed = true;
    this.moved = false;
    this.before = this.active();
    this.active.set(this.at(ev));
  }

  protected drag(ev: PointerEvent) {
    const i = this.at(ev);
    if (this.pressed) {
      if (i !== this.active()) {
        this.moved = true;
        this.active.set(i);
      }
    } else if (ev.pointerType === 'mouse') {
      this.hover.set(i);
    }
  }

  protected up(ev: PointerEvent) {
    if (!this.pressed) return;
    this.pressed = false;
    if (!this.moved && this.before === this.at(ev)) this.active.set(null);
  }

  protected leave(ev: PointerEvent) {
    this.hover.set(null);
    if (ev.type === 'pointercancel') this.pressed = false;
  }
}

export interface StackBar {
  label: string;
  /** Small second line under the label (e.g. the day number). */
  sub?: string;
  /** Bar height, 0..1 of the plot. */
  h: number;
  /** Segments bottom to top; `w` = relative weight. */
  segs: { w: number; color: string }[];
  /** Text above the bar. */
  top?: string;
  /** Outline only (e.g. "what is left"). */
  ghost?: boolean;
  strong?: boolean;
  /** An unfinished day ("today so far"): drawn lighter. */
  partial?: boolean;
}

/** Stacked vertical bars (macros by calories), optional target line and tap-to-pick. */
@Component({
  selector: 'app-stack-bars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="plot" [style.height.px]="height()">
      @if (line() !== null) {
        <div class="line" [style.bottom.%]="line()! * 100"></div>
        @if (lineLabel()) {
          <span class="line-label" [style.bottom.%]="line()! * 100">{{ lineLabel() }}</span>
        }
      }
      @for (b of bars(); track $index) {
        <button
          class="col"
          type="button"
          [class.sel]="selected() === $index"
          [class.dim]="selected() !== null && selected() !== $index"
          [class.partial]="b.partial"
          [disabled]="!pickable()"
          (click)="pick.emit($index)"
          [attr.aria-label]="b.label + (b.top ? ': ' + b.top : '')"
        >
          @if (b.top) {
            <span class="top">{{ b.top }}</span>
          }
          <span class="stack" [class.ghost]="b.ghost" [style.height.%]="b.h * 100">
            @for (s of b.segs; track $index) {
              <span class="part" [style.flex-grow]="s.w" [style.background]="s.color"></span>
            }
          </span>
        </button>
      }
    </div>
    <div class="labels">
      @for (b of bars(); track $index) {
        <span class="lab" [class.strong]="b.strong">{{ b.label }}@if (b.sub) {<small>{{ b.sub }}</small>}</span>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .plot {
      position: relative;
      display: flex;
      gap: 6px;
    }
    .line {
      position: absolute;
      left: 0;
      right: 0;
      border-top: 1.5px dashed var(--ink-3);
      pointer-events: none;
      z-index: 1;
    }
    .line-label {
      position: absolute;
      right: 0;
      margin-bottom: 3px;
      padding: 0 5px;
      border-radius: 6px;
      background: var(--surface);
      color: var(--ink-2);
      font-size: 12.5px;
      font-weight: 600;
      line-height: 18px;
      white-space: nowrap;
      pointer-events: none;
      z-index: 2;
    }
    .col {
      flex: 1;
      min-width: 0;
      height: 100%;
      border: 0;
      padding: 0;
      background: none;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      align-items: center;
      transition: opacity 0.12s;
    }
    .col:disabled {
      cursor: default;
    }
    .col.dim {
      opacity: 0.5;
    }
    .col.partial .stack {
      opacity: 0.5;
    }
    .top {
      font-size: 12.5px;
      color: var(--ink-2);
      font-variant-numeric: tabular-nums;
      margin-bottom: 2px;
      white-space: nowrap;
    }
    .stack {
      width: 100%;
      max-width: 30px;
      display: flex;
      flex-direction: column-reverse;
      border-radius: 3px 3px 0 0;
      overflow: hidden;
      transition: height 0.35s;
      min-height: 0;
    }
    .stack.ghost {
      border: 1.5px dashed var(--kcal);
      background: color-mix(in srgb, var(--kcal) 10%, transparent);
      .part {
        display: none;
      }
    }
    .part {
      display: block;
      flex-basis: 0;
      min-height: 0;
      border-radius: 0;
    }
    .labels {
      display: flex;
      gap: 6px;
      margin-top: 6px;
    }
    .lab {
      flex: 1;
      min-width: 0;
      text-align: center;
      font-size: 12.5px;
      color: var(--ink-3);
      display: flex;
      flex-direction: column;
      small {
        font-size: 12.5px;
      }
    }
    .lab.strong {
      color: var(--ink);
      font-weight: 700;
    }
  `,
})
export class StackBars {
  readonly bars = input.required<StackBar[]>();
  readonly height = input(150);
  /** Target line as a fraction of the plot height (0..1). */
  readonly line = input<number | null>(null);
  /** Text on the target line (e.g. "Target 1 530"). */
  readonly lineLabel = input('');
  readonly selected = input<number | null>(null);
  readonly pickable = input(false);
  readonly pick = output<number>();
}
