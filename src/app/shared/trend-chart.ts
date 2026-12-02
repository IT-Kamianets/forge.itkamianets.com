import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { tint } from '../core/colors';
import { I18n, TPipe } from '../core/i18n.service';

export interface TrendSeries {
  name: string;
  /** Any CSS colour, e.g. 'var(--weight)'. */
  color: string;
  points: { date: string; value: number | null }[];
  /** Raw measurements: draws dots (only while <= 31 days are visible) and a thinner, softer line. */
  dots?: boolean;
  dashed?: boolean;
  area?: boolean;
  /** Break the line at null values instead of connecting across them. */
  gaps?: boolean;
}

interface Prep {
  s: TrendSeries;
  x: number[];
  v: number[];
  /** index i starts a new segment (previous point is null / gap) */
  brk: boolean[];
}

const DAY = 86400000;
const PAD_T = 12;
const PAD_B = 24;
const PAD_R = 12;
const MIN_SPAN = 3;
const DOTS_MAX_DAYS = 31;
const MAX_PTS = 700;
let uidCounter = 0;

const dayNum = (iso: string) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY);
const dayIso = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function lowerBound(a: number[], v: number): number {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (a[m] < v) lo = m + 1;
    else hi = m;
  }
  return lo;
}

function decimals(step: number): number {
  let d = 0;
  while (d < 6 && Math.abs(step * 10 ** d - Math.round(step * 10 ** d)) > 1e-6) d++;
  return d;
}

/** Three nice labels (min, mid, max): the smallest "nice" step so that min + 2 steps covers the data. */
export function niceAxis(lo: number, hi: number): { min: number; step: number } {
  if (!isFinite(lo) || !isFinite(hi)) return { min: 0, step: 1 };
  if (hi - lo < 1e-9) {
    const p = Math.max(Math.abs(hi) * 0.05, 0.5);
    lo -= p;
    hi += p;
  }
  const pad = (hi - lo) * 0.06;
  lo -= pad;
  hi += pad;
  const raw = (hi - lo) / 2;
  const mag = 10 ** Math.floor(Math.log10(raw));
  // fine steps too (1.5, 3, 4): jumping from 2.5 straight to 5 doubled the axis (5 571 kcal -> 10 000)
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 10, 15, 20, 25, 30, 40, 50, 100]) {
    const step = m * mag;
    const min = Math.floor(lo / step + 1e-9) * step;
    if (min + 2 * step >= hi - 1e-9) return { min, step };
  }
  return { min: lo, step: raw };
}

/**
 * Interactive daily line chart. One finger / mouse drag scrubs (cursor + tooltip), two fingers pinch-zoom and pan,
 * mouse wheel zooms, double tap resets to the `window` preset. On touch a vertical swipe scrolls the page (`touch-action: pan-y`);
 * scrubbing starts after a long press or a horizontal drag.
 * `<app-trend-chart [series]="[{name:'Trend', color:'var(--weight)', points}, {name:'Scale', color:'var(--weight)', points: raw, dots:true}]"
 *   [window]="tf()" unit="kg" [digits]="1" [target]="goal" [band]="{min:78,max:80}" [height]="220" />`
 * The y range covers the visible data plus target and band; three nice-rounded labels, three date labels.
 */
@Component({
  selector: 'app-trend-chart',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #wrap class="wrap" [style.height.px]="height()">
      @if (!hasData()) {
        <div class="empty">{{ 'chart.empty' | t }}</div>
      } @else {
        <svg
          #svg
          [attr.width]="w()"
          [attr.height]="height()"
          [attr.viewBox]="'0 0 ' + w() + ' ' + height()"
          role="img"
          [attr.aria-label]="ariaLabel() || ('chart.aria' | t)"
          (pointerdown)="down($event)"
          (pointermove)="move($event)"
          (pointerup)="up($event)"
          (pointercancel)="up($event)"
          (pointerleave)="leave($event)"
          (wheel)="wheel($event)"
          (touchmove)="touchMove($event)"
          (contextmenu)="$event.preventDefault()"
        >
          <defs>
            <clipPath [attr.id]="uid">
              <rect [attr.x]="g().padL - 5" y="0" [attr.width]="g().plotW + 10" [attr.height]="height()" />
            </clipPath>
          </defs>

          @if (g().bandRect; as b) {
            <rect class="band" [style.fill]="bandFill()" [attr.x]="g().padL" [attr.y]="b.y" [attr.width]="g().plotW" [attr.height]="b.h" />
          }
          @for (t of g().ticks; track $index) {
            <line class="grid" [attr.x1]="g().padL" [attr.x2]="g().padL + g().plotW" [attr.y1]="t.y" [attr.y2]="t.y" />
            <text class="tick" [attr.x]="g().padL - 7" [attr.y]="t.y + 4" text-anchor="end">{{ t.label }}</text>
          }
          @if (g().targetY !== null) {
            <line class="target" [attr.x1]="g().padL" [attr.x2]="g().padL + g().plotW" [attr.y1]="g().targetY" [attr.y2]="g().targetY" />
          }
          @for (l of g().xLabels; track $index) {
            <text class="tick" [attr.x]="l.x" [attr.y]="height() - 6" [attr.text-anchor]="l.anchor">{{ l.text }}</text>
          }

          <g [attr.clip-path]="'url(#' + uid + ')'">
            @for (s of g().lines; track $index) {
              @if (s.areaD) {
                <path [attr.d]="s.areaD" [style.fill]="s.color" fill-opacity="0.12" />
              }
              <path
                [attr.d]="s.lineD"
                fill="none"
                [style.stroke]="s.color"
                [attr.stroke-width]="s.width"
                [attr.stroke-dasharray]="s.dash"
                [attr.opacity]="s.opacity"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              @for (p of s.dots; track $index) {
                <circle [attr.cx]="p[0]" [attr.cy]="p[1]" r="2.7" [style.fill]="s.color" />
              }
            }
          </g>

          @if (cursor(); as c) {
            <line class="cursor" [attr.x1]="c.x" [attr.x2]="c.x" [attr.y1]="PAD_T" [attr.y2]="height() - PAD_B" />
            @for (p of c.rows; track $index) {
              <circle [attr.cx]="c.x" [attr.cy]="p.y" r="4.5" class="hot" [style.fill]="p.color" />
            }
          }
        </svg>
        @if (cursor(); as c) {
          <div #tip class="tip" aria-hidden="true">
            <div class="d">{{ c.date }}</div>
            @for (r of c.rows; track $index) {
              <div class="r">
                <i [style.background]="r.color"></i>
                <span class="nm">{{ r.name }}</span>
                <b>{{ r.text }}</b>
              </div>
            }
          </div>
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .wrap {
      position: relative;
      width: 100%;
      user-select: none;
      -webkit-user-select: none;
    }
    svg {
      display: block;
      touch-action: pan-y;
      overflow: visible;
      cursor: crosshair;
    }
    .empty {
      height: 100%;
      display: grid;
      place-items: center;
      color: var(--ink-3);
      font-size: 14px;
      text-align: center;
      border: 1px dashed var(--line);
      border-radius: var(--radius-s);
    }
    .grid {
      stroke: var(--line);
      stroke-width: 1;
      stroke-dasharray: 3 4;
    }
    .tick {
      fill: var(--ink-3);
      font-size: 11px;
      font-variant-numeric: tabular-nums;
    }
    .band {
      fill: var(--range);
    }
    .target {
      stroke: var(--ink-2);
      stroke-width: 1.25;
      stroke-dasharray: 6 4;
      opacity: 0.7;
    }
    .cursor {
      stroke: var(--ink-3);
      stroke-width: 1;
    }
    .hot {
      stroke: var(--surface);
      stroke-width: 2;
    }
    .tip {
      position: absolute;
      left: 0;
      top: 0;
      pointer-events: none;
      min-width: 120px;
      max-width: 80%;
      padding: 8px 10px;
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--line);
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.14);
      font-size: 12.5px;
      white-space: nowrap;
      will-change: transform;
    }
    .d {
      color: var(--ink-3);
      margin-bottom: 4px;
    }
    .r {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .r i {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      flex: none;
    }
    .nm {
      color: var(--ink-2);
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .r b {
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      margin-left: 8px;
    }
  `,
})
export class TrendChart {
  private readonly i18n = inject(I18n);
  private readonly destroyRef = inject(DestroyRef);

  readonly series = input<TrendSeries[]>([]);
  /** Viewport preset: this many days back from the last date, or everything. */
  readonly window = input<number | 'all'>('all');
  readonly unit = input('');
  /** Decimals in the tooltip. */
  readonly digits = input(0);
  readonly height = input(200);
  readonly target = input<number | null>(null);
  readonly band = input<{ min: number; max: number } | null>(null);
  readonly ariaLabel = input('');
  /** The optimal band wears the colour of the first series (the thing shown), not a fixed green. */
  protected readonly bandFill = computed(() => {
    const c = this.series()[0]?.color;
    return c ? tint(c, 16) : 'var(--range)';
  });

  protected readonly PAD_T = PAD_T;
  protected readonly PAD_B = PAD_B;
  protected readonly uid = `tc${++uidCounter}`;
  protected readonly w = signal(320);

  private readonly wrap = viewChild.required<ElementRef<HTMLElement>>('wrap');
  private readonly svg = viewChild<ElementRef<SVGSVGElement>>('svg');
  private readonly tip = viewChild<ElementRef<HTMLElement>>('tip');

  // ---------- data ----------

  private readonly prep = computed<Prep[]>(() =>
    this.series().map((s) => {
      const pts = [...s.points].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
      const x: number[] = [];
      const v: number[] = [];
      const brk: boolean[] = [];
      let gap = true;
      for (const p of pts) {
        if (p.value === null || !isFinite(p.value)) {
          if (s.gaps) gap = true;
          continue;
        }
        x.push(dayNum(p.date));
        v.push(p.value);
        brk.push(gap);
        gap = false;
      }
      return { s, x, v, brk };
    }),
  );

  private readonly domain = computed<[number, number]>(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of this.prep()) {
      if (!p.x.length) continue;
      lo = Math.min(lo, p.x[0]);
      hi = Math.max(hi, p.x[p.x.length - 1]);
    }
    return [lo, hi];
  });

  protected readonly hasData = computed(() => {
    const [lo, hi] = this.domain();
    return isFinite(lo) && hi > lo;
  });

  /** Sorted unique days that hold at least one value (cursor snaps to these). */
  private readonly allDays = computed(() => {
    const set = new Set<number>();
    for (const p of this.prep()) for (const d of p.x) set.add(d);
    return [...set].sort((a, b) => a - b);
  });

  // ---------- viewport ----------

  private readonly preset = computed<[number, number]>(() => {
    const [lo, hi] = this.domain();
    if (!this.hasData()) return [0, 1];
    const win = this.window();
    const a = win === 'all' ? lo : Math.max(lo, hi - (win - 1));
    return [Math.min(a, hi - Math.min(MIN_SPAN, hi - lo)), hi];
  });

  /** User zoom/pan; null = follow the preset. */
  private readonly custom = signal<[number, number] | null>(null);
  /** Intermediate frame while animating to a new target. */
  private readonly shown = signal<[number, number] | null>(null);

  private readonly target$ = computed<[number, number]>(() => {
    const c = this.custom();
    if (!c || !this.hasData()) return this.preset();
    const [lo, hi] = this.domain();
    const span = clamp(c[1] - c[0], Math.min(MIN_SPAN, hi - lo), hi - lo);
    const a = clamp(c[0], lo, hi - span);
    return [a, a + span];
  });

  private readonly view = computed(() => this.shown() ?? this.target$());

  private prevTarget: [number, number] | null = null;
  private tween = 0;

  // ---------- geometry ----------

  private readonly yAxis = computed(() => {
    const [a, b] = this.view();
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of this.prep()) {
      if (!p.x.length) continue;
      const [i0, i1] = this.visIdx(p, a, b, true);
      for (let i = i0; i <= i1; i++) {
        lo = Math.min(lo, p.v[i]);
        hi = Math.max(hi, p.v[i]);
      }
    }
    const t = this.target();
    if (t !== null) {
      lo = Math.min(lo, t);
      hi = Math.max(hi, t);
    }
    const band = this.band();
    if (band) {
      lo = Math.min(lo, band.min);
      hi = Math.max(hi, band.max);
    }
    return niceAxis(lo, hi);
  });

  /** Indices of points inside [a, b]; falls back to the neighbours when none (or when `strict` is false: one extra on each side). */
  private visIdx(p: Prep, a: number, b: number, strict: boolean): [number, number] {
    const n = p.x.length;
    let i0 = lowerBound(p.x, a);
    let i1 = lowerBound(p.x, b + 1e-9) - 1;
    if (strict) {
      if (i0 > i1) {
        i0 = clamp(i1, 0, n - 1);
        i1 = clamp(i1 + 1, 0, n - 1);
      }
      return [i0, i1];
    }
    return [Math.max(0, i0 - 1), Math.min(n - 1, i1 + 1)];
  }

  protected readonly g = computed(() => {
    const W = this.w();
    const H = this.height();
    const [a, b] = this.view();
    const { min, step } = this.yAxis();
    const dec = decimals(step);
    const ticks = [0, 1, 2].map((k) => {
      const v = min + k * step;
      return { v, label: this.i18n.num(v, dec) };
    });
    const padL = 10 + Math.max(...ticks.map((t) => t.label.length)) * 6.6;
    const plotW = Math.max(10, W - padL - PAD_R);
    const plotH = Math.max(10, H - PAD_T - PAD_B);
    const sx = (d: number) => padL + ((d - a) / (b - a)) * plotW;
    const sy = (v: number) => PAD_T + (1 - (v - min) / (2 * step)) * plotH;
    const f = (n: number) => n.toFixed(1);
    const showDots = b - a <= DOTS_MAX_DAYS;
    const baseY = PAD_T + plotH;

    const lines = this.prep().map((p) => {
      const s = p.s;
      if (!p.x.length) return { color: s.color, lineD: '', areaD: '', width: 2, dash: null as string | null, opacity: 1, dots: [] as [number, number][] };
      const [i0, i1] = this.visIdx(p, a, b, false);
      const stride = Math.max(1, Math.ceil((i1 - i0 + 1) / MAX_PTS));
      let d = '';
      let area = '';
      let segStart = -1;
      let prevX = 0;
      const dots: [number, number][] = [];
      const idxs: number[] = [];
      for (let i = i0; i <= i1; i += stride) idxs.push(i);
      if (idxs[idxs.length - 1] !== i1) idxs.push(i1);
      for (const i of idxs) {
        const x = sx(p.x[i]);
        const y = sy(p.v[i]);
        const brk = p.brk[i] && i !== i0;
        if (d === '' || brk) {
          if (s.area && segStart >= 0) area += `L${f(prevX)},${f(baseY)}Z`;
          d += `M${f(x)},${f(y)}`;
          area += `M${f(x)},${f(baseY)}L${f(x)},${f(y)}`;
          segStart = i;
        } else {
          d += `L${f(x)},${f(y)}`;
          area += `L${f(x)},${f(y)}`;
        }
        prevX = x;
        if (showDots && s.dots && p.x[i] >= a - 0.5 && p.x[i] <= b + 0.5) dots.push([+f(x), +f(y)]);
      }
      if (s.area && segStart >= 0) area += `L${f(prevX)},${f(baseY)}Z`;
      return {
        color: s.color,
        lineD: d,
        areaD: s.area ? area : '',
        width: s.dots ? 1.5 : 2.4,
        dash: s.dashed ? '6 5' : null,
        opacity: s.dots ? 0.6 : 1,
        dots,
      };
    });

    const span = b - a;
    const fmt = (n: number) => {
      const iso = dayIso(Math.round(n));
      if (span > 330) {
        const m = this.i18n.date(iso, { month: 'short' }).replace(/\.$/, '');
        return `${m} ${iso.slice(0, 4)}`;
      }
      return this.i18n.date(iso, { day: 'numeric', month: 'short' });
    };
    const t = this.target();
    const band = this.band();
    return {
      padL,
      plotW,
      plotH,
      sx,
      sy,
      a,
      b,
      ticks: ticks.map((tk) => ({ y: sy(tk.v), label: tk.label })),
      lines,
      targetY: t !== null ? sy(t) : null,
      bandRect: band ? { y: sy(band.max), h: Math.max(1, sy(band.min) - sy(band.max)) } : null,
      xLabels: [
        { x: padL, anchor: 'start', text: fmt(a) },
        { x: padL + plotW / 2, anchor: 'middle', text: fmt((a + b) / 2) },
        { x: padL + plotW, anchor: 'end', text: fmt(b) },
      ],
    };
  });

  // ---------- cursor / tooltip ----------

  private readonly cursorDay = signal<number | null>(null);

  protected readonly cursor = computed(() => {
    const day = this.cursorDay();
    if (day === null || !this.hasData()) return null;
    const g = this.g();
    const rows: { name: string; color: string; text: string; y: number }[] = [];
    for (const p of this.prep()) {
      const i = lowerBound(p.x, day);
      if (p.x[i] !== day) continue;
      const u = this.unit();
      rows.push({
        name: p.s.name,
        color: p.s.color,
        text: this.i18n.num(p.v[i], this.digits()) + (u ? ' ' + u : ''),
        y: g.sy(p.v[i]),
      });
    }
    if (!rows.length) return null;
    return {
      x: g.sx(day),
      date: this.i18n.date(dayIso(day), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
      rows,
    };
  });

  constructor() {
    // measure width
    afterNextRender(() => {
      const el = this.wrap().nativeElement;
      this.w.set(Math.max(120, el.clientWidth));
      const ro = new ResizeObserver(() => this.w.set(Math.max(120, el.clientWidth)));
      ro.observe(el);
      this.destroyRef.onDestroy(() => ro.disconnect());
    });

    // a new preset: forget the manual zoom
    effect(() => {
      this.window();
      untracked(() => this.custom.set(null));
    });

    // animate to a new target view (preset change, reset); gestures bypass this
    effect(() => {
      const t = this.target$();
      untracked(() => this.animateTo(t));
    });

    // place the tooltip next to the cursor, clamped inside the chart
    afterRenderEffect(() => {
      const c = this.cursor();
      const el = this.tip()?.nativeElement;
      if (!c || !el) return;
      const W = this.w();
      const H = this.height();
      const tw = el.offsetWidth;
      const th = el.offsetHeight;
      const top = Math.min(...c.rows.map((r) => r.y));
      let x = clamp(c.x - tw / 2, 0, W - tw);
      let y = top - th - 14;
      if (y < 0) {
        x = c.x + 16 + tw <= W ? c.x + 16 : Math.max(0, c.x - 16 - tw);
        y = clamp(top - th / 2, 0, H - th);
      }
      el.style.transform = `translate(${x}px, ${y}px)`;
    });

    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(this.tween);
      cancelAnimationFrame(this.raf);
    });
  }

  private animateTo(t: [number, number]) {
    cancelAnimationFrame(this.tween);
    const from = this.shown() ?? this.prevTarget ?? t;
    this.prevTarget = t;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.gesturing || reduce || (Math.abs(from[0] - t[0]) < 0.01 && Math.abs(from[1] - t[1]) < 0.01)) {
      this.shown.set(null);
      return;
    }
    const t0 = performance.now();
    const dur = 240;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - (1 - k) ** 3;
      if (k >= 1) {
        this.shown.set(null);
        return;
      }
      this.shown.set([from[0] + (t[0] - from[0]) * e, from[1] + (t[1] - from[1]) * e]);
      this.tween = requestAnimationFrame(step);
    };
    this.shown.set(from);
    this.tween = requestAnimationFrame(step);
  }

  // ---------- gestures ----------

  private readonly pointers = new Map<number, { x: number; y: number }>();
  private left = 0;
  private gesturing = false;
  /** after a pinch the remaining finger must not scrub */
  private mute = false;
  private pinch: { dist: number; anchor: number; span: number } | null = null;
  private tap: { t: number; x: number; y: number; moved: boolean } | null = null;
  private lastTap: { t: number; x: number; y: number } | null = null;
  private pending: [number, number] | null = null;
  private raf = 0;
  /** touch: scrubbing started (long press or horizontal drag) */
  private scrubbing = false;
  private pressTimer = 0;

  private domainSpan(): number {
    const [lo, hi] = this.domain();
    return hi - lo;
  }

  private dayAt(px: number): number {
    const g = this.g();
    const k = clamp((px - g.padL) / g.plotW, 0, 1);
    return g.a + k * (g.b - g.a);
  }

  private setCursorAt(px: number) {
    const days = this.allDays();
    if (!days.length) return;
    const d = this.dayAt(px);
    const i = lowerBound(days, d);
    const prev = days[Math.max(0, i - 1)];
    const next = days[Math.min(days.length - 1, i)];
    this.cursorDay.set(Math.abs(d - prev) <= Math.abs(next - d) ? prev : next);
  }

  /** Apply a new viewport (clamped), at most once per frame. */
  private setView(a: number, span: number) {
    const [lo, hi] = this.domain();
    const total = hi - lo;
    const s = clamp(span, Math.min(MIN_SPAN, total), total);
    const start = clamp(a, lo, hi - s);
    this.pending = [start, start + s];
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      if (!this.pending) return;
      cancelAnimationFrame(this.tween);
      this.shown.set(null);
      this.custom.set(this.pending);
      this.prevTarget = this.pending;
      this.pending = null;
    });
  }

  protected down(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const svg = this.svg()?.nativeElement;
    if (!svg) return;
    this.left = svg.getBoundingClientRect().left;
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {}
    const p = { x: e.clientX - this.left, y: e.clientY };
    this.pointers.set(e.pointerId, p);
    cancelAnimationFrame(this.tween);
    if (this.shown()) {
      const cur = this.shown()!;
      this.shown.set(null);
      this.custom.set(cur);
    }
    if (this.pointers.size === 1) {
      this.mute = false;
      this.tap = { t: performance.now(), x: p.x, y: p.y, moved: false };
      if (e.pointerType === 'touch') {
        // a finger scrolls the page first; scrubbing begins after a long press or a horizontal drag
        this.scrubbing = false;
        clearTimeout(this.pressTimer);
        this.pressTimer = window.setTimeout(() => {
          if (this.pointers.size === 1 && this.tap && !this.tap.moved) {
            this.scrubbing = true;
            this.setCursorAt(this.tap.x);
            try {
              navigator.vibrate?.(8);
            } catch {}
          }
        }, 320);
      } else {
        this.scrubbing = true;
        this.setCursorAt(p.x);
      }
    } else if (this.pointers.size === 2) {
      clearTimeout(this.pressTimer);
      this.scrubbing = false;
      const [p1, p2] = [...this.pointers.values()];
      const [a, b] = this.view();
      this.gesturing = true;
      this.mute = true;
      this.tap = null;
      this.cursorDay.set(null);
      this.pinch = {
        dist: Math.max(20, Math.hypot(p1.x - p2.x, p1.y - p2.y)),
        anchor: this.dayAt((p1.x + p2.x) / 2),
        span: b - a,
      };
    }
  }

  protected move(e: PointerEvent) {
    const p = this.pointers.get(e.pointerId);
    if (!p) {
      // mouse hover
      if (e.pointerType === 'mouse' && this.pointers.size === 0 && this.svg()) {
        this.left = this.svg()!.nativeElement.getBoundingClientRect().left;
        this.setCursorAt(e.clientX - this.left);
      }
      return;
    }
    p.x = e.clientX - this.left;
    p.y = e.clientY;
    if (this.pointers.size >= 2 && this.pinch) {
      const [p1, p2] = [...this.pointers.values()];
      const dist = Math.max(20, Math.hypot(p1.x - p2.x, p1.y - p2.y));
      const cx = (p1.x + p2.x) / 2;
      const span = this.pinch.span * (this.pinch.dist / dist);
      const [lo, hi] = this.domain();
      const s = clamp(span, Math.min(MIN_SPAN, hi - lo), hi - lo);
      const g = this.g();
      this.setView(this.pinch.anchor - ((cx - g.padL) / g.plotW) * s, s);
      return;
    }
    if (this.mute) return;
    if (this.tap && Math.hypot(p.x - this.tap.x, p.y - this.tap.y) > 8) {
      if (!this.tap.moved && !this.scrubbing && e.pointerType === 'touch') {
        clearTimeout(this.pressTimer);
        if (Math.abs(p.x - this.tap.x) > Math.abs(p.y - this.tap.y)) this.scrubbing = true;
      }
      this.tap.moved = true;
    }
    if (this.scrubbing) this.setCursorAt(p.x);
  }

  /** Once scrubbing, the finger must not scroll the page. */
  protected touchMove(e: TouchEvent) {
    if (this.scrubbing && e.cancelable) e.preventDefault();
  }

  protected up(e: PointerEvent) {
    clearTimeout(this.pressTimer);
    this.scrubbing = false;
    const had = this.pointers.delete(e.pointerId);
    if (!had) return;
    const svg = this.svg()?.nativeElement;
    if (svg?.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
    if (this.pointers.size < 2) {
      this.pinch = null;
      this.gesturing = false;
    }
    if (this.pointers.size === 0) {
      const tap = this.tap;
      this.tap = null;
      if (tap && !tap.moved && e.type === 'pointerup' && performance.now() - tap.t < 300) {
        const last = this.lastTap;
        if (last && tap.t - last.t < 350 && Math.hypot(tap.x - last.x, tap.y - last.y) < 30) {
          this.lastTap = null;
          this.reset();
        } else {
          this.lastTap = { t: tap.t, x: tap.x, y: tap.y };
        }
      }
      if (e.pointerType !== 'mouse') this.cursorDay.set(null);
    }
  }

  protected leave(e: PointerEvent) {
    if (e.pointerType === 'mouse' && this.pointers.size === 0) this.cursorDay.set(null);
  }

  protected wheel(e: WheelEvent) {
    if (!this.hasData()) return;
    e.preventDefault();
    const svg = this.svg()?.nativeElement;
    if (!svg) return;
    const px = e.clientX - svg.getBoundingClientRect().left;
    const k = e.deltaMode === 1 ? 16 : 1;
    const [a, b] = this.view();
    const span = b - a;
    const g = this.g();
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      this.setView(a + ((e.deltaX * k) / g.plotW) * span, span);
      return;
    }
    const s = clamp(span * Math.exp(e.deltaY * k * 0.0015), Math.min(MIN_SPAN, this.domainSpan()), this.domainSpan());
    const anchor = this.dayAt(px);
    this.setView(anchor - ((px - g.padL) / g.plotW) * s, s);
    this.setCursorAt(px);
  }

  /** Back to the preset viewport (also on double tap). */
  protected reset() {
    this.custom.set(null);
  }
}
