import { ChangeDetectionStrategy, Component, afterNextRender, computed, input, signal } from '@angular/core';

/**
 * Nutrient progress bar. Up to the target the fill uses 0–80 % of the width; above it the last 20 %
 * stretch to max(target × 1.25, range max × 1.1, eaten × 1.1). The optimal range is a soft band,
 * the target a thin tick (not drawn for ceiling-only nutrients). The fill grows in once on load.
 */
@Component({
  selector: 'app-nbar',
  host: { '[style.--band-color]': 'color()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="track" [style.height.px]="height()">
      @if (band(); as b) {
        <div class="band" [style.left.%]="b.left" [style.width.%]="b.width"></div>
      }
      <div class="fill" [style.width.%]="shown() ? fill() : 0" [style.background]="color()"></div>
      @if (tick() !== null) {
        <div class="mark" [style.left.%]="tick()"></div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .track {
      position: relative;
      background: var(--track);
      border-radius: 3px;
      overflow: hidden;
    }
    .fill {
      position: absolute;
      inset: 0 auto 0 0;
      border-radius: 3px;
      transition: width 0.8s cubic-bezier(0.2, 0.7, 0.2, 1);
    }
    .band {
      position: absolute;
      top: 0;
      bottom: 0;
      background: color-mix(in srgb, var(--band-color, var(--carbs)) 18%, transparent);
      z-index: 1;
    }
    .mark {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 2px;
      margin-left: -1px;
      background: var(--ink);
      opacity: 0.55;
      z-index: 2;
    }
  `,
})
export class NutrientBar {
  readonly value = input(0);
  /** null = no goal: only the fill relative to a loose scale. */
  readonly target = input<number | null>(null);
  readonly min = input<number | null>(null);
  readonly max = input<number | null>(null);
  readonly color = input('var(--ink-2)');
  readonly height = input(6);

  protected readonly shown = signal(false);

  constructor() {
    afterNextRender(() => requestAnimationFrame(() => this.shown.set(true)));
  }

  private readonly scaleMax = computed(() => {
    const t = this.target() ?? 0;
    return Math.max(t * 1.25, (this.max() ?? 0) * 1.1, this.value() * 1.1, 1e-9);
  });

  /** Value to fraction of the bar width (0..1). */
  private frac(v: number): number {
    const t = this.target();
    const top = this.scaleMax();
    if (t === null || t <= 0) return Math.max(0, Math.min(1, v / top));
    const f = v <= t ? (v / t) * 0.8 : 0.8 + ((v - t) / Math.max(1e-9, top - t)) * 0.2;
    return Math.max(0, Math.min(1, f));
  }

  protected readonly fill = computed(() => this.frac(this.value()) * 100);

  protected readonly band = computed(() => {
    const lo = this.min();
    const hi = this.max();
    if (lo === null || hi === null || hi <= lo || this.target() === null) return null;
    const left = this.frac(lo) * 100;
    return { left, width: this.frac(hi) * 100 - left };
  });

  protected readonly tick = computed(() => {
    const t = this.target();
    return t === null || t <= 0 ? null : this.frac(t) * 100;
  });
}
