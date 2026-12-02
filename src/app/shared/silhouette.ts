import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Placeholder body figure. Waist and hip width grow with body fat, so the
 * visual body-fat picker and empty photo slots have something to show
 * until real reference images exist.
 */
@Component({
  selector: 'app-silhouette',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 100 160" aria-hidden="true">
      <circle cx="50" cy="18" r="11" />
      <path [attr.d]="body()" />
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
      fill: currentColor;
    }
  `,
})
export class Silhouette {
  readonly bf = input(15);
  readonly female = input(false);
  readonly side = input(false);

  protected readonly body = computed(() => {
    const f = Math.max(0, this.bf() - (this.female() ? 12 : 5)) / 30;
    const shoulder = this.side() ? 13 + f * 4 : this.female() ? 21 : 25;
    const waist = (this.side() ? 11 : this.female() ? 13 : 16) + f * 12;
    const hip = (this.side() ? 12 : this.female() ? 21 : 18) + f * 8;
    const belly = this.side() ? f * 9 : 0;
    const c = 50;
    return [
      `M${c - 5},29 L${c + 5},29`,
      `Q${c + shoulder},31 ${c + shoulder},40`,
      `L${c + shoulder + 2},78 L${c + shoulder - 3},80 L${c + shoulder - 6},50`,
      `Q${c + waist + belly},66 ${c + waist + belly},76`,
      `Q${c + hip},86 ${c + hip},96`,
      `L${c + 9},152 L${c + 2},152 L${c},104`,
      `L${c - 2},152 L${c - 9},152`,
      `L${c - hip},96 Q${c - hip},86 ${c - waist},76`,
      `Q${c - waist},66 ${c - shoulder + 6},50`,
      `L${c - shoulder + 3},80 L${c - shoulder - 2},78 L${c - shoulder},40`,
      `Q${c - shoulder},31 ${c - 5},29 Z`,
    ].join(' ');
  });
}
