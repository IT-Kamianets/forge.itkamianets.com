import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { I18n, TPipe } from '../../../core/i18n.service';
import { Macros } from '../../../core/models';

/** "227 kcal  P 8 · F 4 · C 41": calories, then the macros in Б·Ж·В order with coloured letters. */
@Component({
  selector: 'app-macro-line',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (withKcal()) {
      <span class="g"><b class="kc">{{ i18n.num(m().kcal) }}</b> {{ 'unit.kcal' | t }}</span>
    }
    <span class="g">
      <i class="p">{{ 'macro.p' | t }}</i>&nbsp;{{ i18n.num(m().protein) }}<span class="d"> · </span><i class="f">{{ 'macro.f' | t }}</i>&nbsp;{{ i18n.num(m().fat) }}<span class="d"> · </span><i class="c">{{ 'macro.c' | t }}</i>&nbsp;{{ i18n.num(m().carbs) }}
    </span>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      column-gap: 10px;
      font-variant-numeric: tabular-nums;
    }
    .g {
      white-space: nowrap;
    }
    .kc {
      color: var(--kcal);
      font-weight: 700;
    }
    i {
      font-style: normal;
      font-weight: 700;
    }
    .p {
      color: var(--protein);
    }
    .f {
      color: var(--fat);
    }
    .c {
      color: var(--carbs);
    }
    .d {
      color: var(--ink-3);
    }
  `,
})
export class MacroLine {
  protected readonly i18n = inject(I18n);
  readonly m = input.required<Macros>();
  readonly withKcal = input(true);
}
