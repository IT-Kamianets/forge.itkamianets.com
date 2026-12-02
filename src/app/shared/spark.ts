import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Tiny line chart for tiles: no axes, just the shape and the last point. */
@Component({
  selector: 'app-spark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
      @if (area()) {
        <path [attr.d]="areaD()" [style.fill]="color()" opacity="0.12" />
      }
      <path [attr.d]="lineD()" fill="none" [style.stroke]="color()" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" />
    </svg>
    @if (last(); as p) {
      <span class="dot" [style.left.%]="p.x" [style.top.%]="(p.y / 32) * 100" [style.background]="color()"></span>
    }
  `,
  styles: `
    :host {
      display: block;
      position: relative;
      height: 34px;
    }
    svg {
      width: 100%;
      height: 100%;
      display: block;
      overflow: visible;
    }
    .dot {
      position: absolute;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      transform: translate(-50%, -50%);
      box-shadow: 0 0 0 2px var(--surface);
    }
  `,
})
export class Spark {
  readonly values = input<number[]>([]);
  readonly color = input('var(--ink)');
  readonly area = input(true);

  private readonly pts = computed(() => {
    const v = this.values();
    if (!v.length) return [];
    const lo = Math.min(...v);
    const hi = Math.max(...v);
    const span = hi - lo || 1;
    return v.map((y, i) => ({ x: v.length === 1 ? 100 : (i / (v.length - 1)) * 100, y: 28 - ((y - lo) / span) * 24 }));
  });
  protected readonly lineD = computed(() => this.pts().map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(''));
  protected readonly areaD = computed(() => (this.pts().length ? `${this.lineD()}L100,32L0,32Z` : ''));
  protected readonly last = computed(() => this.pts().at(-1));
}
