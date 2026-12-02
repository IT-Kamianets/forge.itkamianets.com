import { ChangeDetectionStrategy, Component, OnDestroy, input, output } from '@angular/core';
import { TPipe } from '../core/i18n.service';
import { Icon } from './icon';

/** Open sheets, oldest first: Escape (and the Android back button) closes only the top one. */
const open: Sheet[] = [];

/** Bottom sheet used for every form and picker. */
@Component({
  selector: 'app-sheet',
  imports: [Icon, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'onEscape($event)' },
  template: `
    <div class="backdrop" (click)="closed.emit()"></div>
    <section class="sheet" [class.tall]="tall()" role="dialog" [attr.aria-label]="title()">
      @if (!bare()) {
        <header class="spread">
          <h3>{{ title() }}</h3>
          <button class="icon-btn" (click)="closed.emit()" [attr.aria-label]="'common.close' | t"><app-icon name="close" [size]="18" /></button>
        </header>
      }
      <div class="body"><ng-content /></div>
    </section>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 50;
      display: flex;
      align-items: flex-end;
      justify-content: center;
    }
    .backdrop {
      position: absolute;
      inset: 0;
      background: rgba(10, 12, 16, 0.42);
      animation: fade 0.15s ease-out;
    }
    .sheet {
      position: relative;
      width: 100%;
      max-width: 560px;
      max-height: 88dvh;
      display: flex;
      flex-direction: column;
      background: var(--bg);
      border-radius: 22px 22px 0 0;
      border-top: 1px solid var(--line);
      box-shadow: 0 -10px 40px rgba(0, 0, 0, 0.18);
      padding: 14px 16px calc(16px + env(safe-area-inset-bottom));
      animation: rise 0.2s ease-out;
    }
    header {
      margin-bottom: 12px;
    }
    .sheet.tall {
      height: 92dvh;
      max-height: 92dvh;
    }
    .sheet.tall .body {
      flex: 1;
    }
    h3 {
      margin: 0;
      font-size: 18px;
      font-weight: 750;
    }
    .body {
      overflow-y: auto;
      margin: 0 -16px;
      padding: 0 16px 4px;
    }
    @keyframes rise {
      from {
        transform: translateY(40px);
        opacity: 0;
      }
    }
    @keyframes fade {
      from {
        opacity: 0;
      }
    }
  `,
})
export class Sheet implements OnDestroy {
  constructor() {
    open.push(this);
  }

  readonly title = input('');
  /** No title row: the content brings its own top bar. */
  readonly bare = input(false);
  /** Fixed tall height (for full flows like adding food). */
  readonly tall = input(false);
  readonly closed = output<void>();

  protected onEscape(ev: Event) {
    if (ev.defaultPrevented || open.at(-1) !== this) return;
    ev.preventDefault();
    this.closed.emit();
  }

  ngOnDestroy() {
    open.splice(open.indexOf(this), 1);
  }
}
