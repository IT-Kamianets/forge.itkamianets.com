import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { TPipe } from '../core/i18n.service';

export type Timeframe = 7 | 30 | 90 | 180 | 365 | 'all';
export const ALL_TIMEFRAMES: Timeframe[] = [7, 30, 90, 180, 365, 'all'];

/**
 * Segmented pills 1W 1M 3M 6M 1Y All (localised).
 * `<app-timeframe [(value)]="tf" />` or a subset: `<app-timeframe [(value)]="tf" [options]="[7, 30, 'all']" />`
 */
@Component({
  selector: 'app-timeframe',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="seg" role="group" [attr.aria-label]="'pick.tfAria' | t">
      @for (o of options(); track o) {
        <button type="button" [class.on]="o === value()" [attr.aria-pressed]="o === value()" (click)="value.set(o)">
          {{ 'pick.tf.' + o | t }}
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .seg button {
      padding-inline: 4px;
      min-width: 0;
    }
  `,
})
export class TimeframePills {
  readonly value = model<Timeframe>(30);
  readonly options = input<Timeframe[]>(ALL_TIMEFRAMES);
}
