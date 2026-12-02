import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Thin progress bar; an optional shaded band marks an optimal range. */
@Component({
  selector: 'app-bar',
  host: { '[style.--band-color]': 'color()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="track" [style.height.px]="height()">
      @if (band(); as b) {
        <div class="band" [style.left.%]="b.left" [style.width.%]="b.width"></div>
      }
      <div class="fill" [style.width.%]="fill()" [style.background]="color()"></div>
      @if (mark() !== null) {
        <div class="mark" [style.left.%]="mark()"></div>
      }
    </div>
  `,
  styles: `
    .track {
      position: relative;
      background: var(--track);
      border-radius: 2px;
      overflow: hidden;
    }
    .fill {
      position: absolute;
      inset: 0 auto 0 0;
      border-radius: 2px;
      transition: width 0.3s;
    }
    .band {
      position: absolute;
      top: 0;
      bottom: 0;
      background: color-mix(in srgb, var(--band-color, var(--carbs)) 18%, transparent);
    }
    .mark {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 2px;
      margin-left: -1px;
      background: var(--ink);
      opacity: 0.55;
    }
  `,
})
export class Bar {
  readonly value = input(0);
  readonly max = input(1);
  readonly color = input('var(--ink)');
  readonly height = input(6);
  /** Optional optimal range and target marker, in the same units as value. */
  readonly rangeMin = input<number | null>(null);
  readonly rangeMax = input<number | null>(null);
  readonly target = input<number | null>(null);

  private readonly scale = computed(() => Math.max(this.max(), 1e-9));
  protected readonly fill = computed(() => Math.min(100, (this.value() / this.scale()) * 100));
  protected readonly band = computed(() => {
    const lo = this.rangeMin();
    const hi = this.rangeMax();
    if (lo === null || hi === null) return null;
    const left = Math.min(100, (lo / this.scale()) * 100);
    return { left, width: Math.min(100, (hi / this.scale()) * 100) - left };
  });
  protected readonly mark = computed(() => {
    const t = this.target();
    return t === null ? null : Math.min(100, (t / this.scale()) * 100);
  });
}
