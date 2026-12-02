import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TPipe } from '../../core/i18n.service';
import { PageHeader } from '../../shared/page-header';
import { BalanceHistory } from './balance-history';
import { MacroHistory } from './macro-history';

/**
 * `/history/intake` (calories and macros) and `/history/balance` (eaten vs expenditure or targets):
 * the full history behind the Overview week and balance cards, over any period up to everything.
 */
@Component({
  selector: 'app-history-page',
  imports: [TPipe, PageHeader, MacroHistory, BalanceHistory],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <app-page-header [title]="(kind() === 'balance' ? 'hist.balance.title' : 'hist.intake.title') | t" [back]="true" />
      @if (kind() === 'balance') {
        <app-balance-history />
      } @else {
        <app-macro-history [table]="true" [height]="170" />
      }
    </main>
  `,
})
export class HistoryPage {
  /** Route parameter: 'intake' (default) or 'balance'. */
  readonly kind = input<string>('intake');
}
