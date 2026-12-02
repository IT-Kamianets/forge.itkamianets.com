import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TPipe } from '../core/i18n.service';
import { Icon } from './icon';

/** Page title row. Detail pages get a back arrow; actions go in the content slot. */
@Component({
  selector: 'app-page-header',
  imports: [Icon, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="ph">
      @if (back()) {
        <button class="icon-btn raised" (click)="goBack()" [attr.aria-label]="'common.back' | t"><app-icon name="left" [size]="18" /></button>
      }
      <div class="titles">
        <h1 [class.small-title]="back()">{{ title() }}</h1>
        @if (sub()) {
          <div class="sub">{{ sub() }}</div>
        }
      </div>
      <div class="actions"><ng-content /></div>
    </header>
  `,
  styles: `
    .ph {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 8px 0 16px;
    }
    .titles {
      flex: 1;
      min-width: 0;
    }
    h1 {
      margin: 0;
      font-size: 28px;
      font-weight: 800;
      letter-spacing: -0.02em;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    h1.small-title {
      font-size: 22px;
    }
    .sub {
      color: var(--ink-3);
      font-size: 13.5px;
      margin-top: 1px;
    }
    .actions {
      display: flex;
      gap: 8px;
      flex: none;
    }
    .raised {
      background: var(--surface);
      box-shadow: var(--shadow);
    }
  `,
})
export class PageHeader {
  readonly title = input('');
  readonly sub = input('');
  readonly back = input(false);

  protected goBack() {
    if (history.length > 1) history.back();
    else location.assign('/overview');
  }
}
