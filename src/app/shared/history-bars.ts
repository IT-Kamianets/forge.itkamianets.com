import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

export interface HBar {
  /** Bar height, 0..1 of the plot. 0 draws nothing (no data). */
  h: number;
  /** Stacked parts bottom to top (`w` = relative weight); empty = one block in `color`. */
  segs?: { w: number; color: string }[];
  /** Unfinished day ("today so far"): drawn lighter. */
  partial?: boolean;
}

/**
 * Bars for a long history: any number of bars (days, weeks or months), optional line over them
 * (per bar, 0..1, null = unknown), a few axis labels, tap or drag across the bars to select one
 * (the selection is the two-way `selected`; the parent shows its numbers). Tap the selected bar again to clear it.
 */
@Component({
  selector: 'app-history-bars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="plot"
      [style.height.px]="height()"
      (pointerdown)="down($event)"
      (pointermove)="drag($event)"
      (pointerup)="up($event)"
      (pointercancel)="cancel()"
      role="img"
      [attr.aria-label]="ariaLabel()"
    >
      <div class="bars" [class.thin]="bars().length > 45" [class.mid]="bars().length > 16 && bars().length <= 45">
        @for (b of bars(); track $index) {
          <div class="col" [class.on]="selected() === $index" [class.dim]="selected() !== null && selected() !== $index" [class.partial]="b.partial">
            @if (b.h > 0) {
              <span class="stack" [style.height.%]="b.h * 100" [style.background]="b.segs?.length ? null : color()">
                @for (s of b.segs ?? []; track $index) {
                  <span class="part" [style.flex-grow]="s.w" [style.background]="s.color"></span>
                }
              </span>
            }
          </div>
        }
      </div>
      @if (linePath(); as d) {
        <svg class="line" [attr.viewBox]="'0 0 ' + bars().length + ' 100'" preserveAspectRatio="none" aria-hidden="true">
          <path [attr.d]="d" [style.stroke]="lineColor()" [attr.stroke-dasharray]="dashed() ? '5 4' : null" />
        </svg>
      }
    </div>
    <div class="labels">
      @for (l of labels(); track l.i) {
        <span [style.left.%]="((l.i + 0.5) / bars().length) * 100" [class.l]="l.i / bars().length < 0.08" [class.r]="l.i / bars().length > 0.92">{{ l.text }}</span>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      user-select: none;
      -webkit-user-select: none;
    }
    .plot {
      position: relative;
      touch-action: pan-y;
      cursor: pointer;
    }
    .bars {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: flex-end;
      gap: 4px;
    }
    .bars.mid {
      gap: 2px;
    }
    .bars.thin {
      gap: 1px;
    }
    .col {
      flex: 1;
      min-width: 0;
      height: 100%;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      transition: opacity 0.12s;
    }
    .col.dim {
      opacity: 0.45;
    }
    .col.partial .stack {
      opacity: 0.5;
    }
    .stack {
      width: 100%;
      max-width: 30px;
      display: flex;
      flex-direction: column-reverse;
      border-radius: 3px 3px 0 0;
      overflow: hidden;
      min-height: 2px;
    }
    .thin .stack {
      border-radius: 1px 1px 0 0;
    }
    .part {
      display: block;
      flex-basis: 0;
      min-height: 0;
    }
    .line {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: visible;
      pointer-events: none;
      path {
        fill: none;
        stroke-width: 2;
        vector-effect: non-scaling-stroke;
        stroke-linejoin: round;
        stroke-linecap: round;
      }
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
    }
  `,
})
export class HistoryBars {
  readonly bars = input.required<HBar[]>();
  /** One value per bar, 0..1 of the plot height; null breaks the line. */
  readonly line = input<(number | null)[] | null>(null);
  readonly lineColor = input('var(--ink-2)');
  readonly dashed = input(false);
  /** Colour of single-block bars. */
  readonly color = input('var(--kcal)');
  readonly height = input(150);
  readonly labels = input<{ i: number; text: string }[]>([]);
  readonly ariaLabel = input('');
  readonly selected = model<number | null>(null);

  protected readonly linePath = computed(() => {
    const l = this.line();
    if (!l || !l.some((v) => v !== null)) return '';
    let d = '';
    let open = false;
    l.forEach((v, i) => {
      if (v === null) {
        open = false;
        return;
      }
      d += `${open ? 'L' : 'M'}${i + 0.5},${(100 - Math.max(0, Math.min(1.2, v)) * 100).toFixed(1)}`;
      open = true;
    });
    return d;
  });

  private pressed = false;
  private moved = false;
  private before: number | null = null;

  private at(ev: PointerEvent): number {
    const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    const n = this.bars().length;
    return Math.max(0, Math.min(n - 1, Math.floor(((ev.clientX - rect.left) / Math.max(1, rect.width)) * n)));
  }

  protected down(ev: PointerEvent) {
    this.pressed = true;
    this.moved = false;
    this.before = this.selected();
    this.selected.set(this.at(ev));
  }

  protected drag(ev: PointerEvent) {
    if (!this.pressed) return;
    const i = this.at(ev);
    if (i !== this.selected()) {
      this.moved = true;
      this.selected.set(i);
    }
  }

  protected up(ev: PointerEvent) {
    if (!this.pressed) return;
    this.pressed = false;
    if (!this.moved && this.before === this.at(ev)) this.selected.set(null);
  }

  protected cancel() {
    this.pressed = false;
    this.selected.set(this.before);
  }
}
