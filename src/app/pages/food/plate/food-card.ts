import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { I18n, TPipe } from '../../../core/i18n.service';
import { Food } from '../../../core/models';
import { Icon } from '../../../shared/icon';
import { Amount } from '../amount-picker';
import { MacroLine } from './macro-line';
import { SwipeRow } from './swipe-row';
import { PlateStore, macrosOf } from './plate-store';

/**
 * One food in a list: emoji, name (up to 2 lines), "126 g · 1 serving", "kcal  Б · Ж · В", a "+" that puts it on the plate, tap = configurator.
 * Swipe right = same as "+"; swipe left (history cards only) = hide.
 */
@Component({
  selector: 'app-food-card',
  imports: [SwipeRow, Icon, TPipe, MacroLine],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-swipe-row
      [rightLabel]="'plate.add' | t"
      [leftLabel]="canHide() ? ('plate.hide' | t) : ''"
      leftIcon="eyeOff"
      (swipedRight)="add.emit()"
      (swipedLeft)="hide.emit()"
    >
      <div class="card-row" (click)="open.emit()" role="button" tabindex="0" (keydown.enter)="open.emit()">
        <span class="emoji">{{ emojiText() }}</span>
        <span class="fname">
          <span class="nm">{{ title() }}</span>
          <span class="meta small muted num">
            <span class="amt">{{ amountText() }}</span>
            <app-macro-line [m]="m()" />
          </span>
        </span>
        @if (dismissable()) {
          <button class="hit" (click)="dismissed.emit(); $event.stopPropagation()" [attr.aria-label]="'plate.dismiss' | t"><span class="dot"><app-icon name="close" [size]="15" /></span></button>
        }
        @if (menu()) {
          <button class="hit" (click)="more.emit(); $event.stopPropagation()" [attr.aria-label]="'plate.more' | t"><span class="dot"><app-icon name="more" [size]="16" /></span></button>
        }
        <button class="hit" (click)="add.emit(); $event.stopPropagation()" [attr.aria-label]="'plate.add' | t"><span class="dot"><app-icon name="plus" [size]="16" /></span></button>
      </div>
    </app-swipe-row>
  `,
  styles: `
    .card-row {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 6px 8px 14px;
      cursor: pointer;
    }
    .emoji {
      font-size: 22px;
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: var(--surface-2);
      display: grid;
      place-items: center;
      flex: none;
    }
    .fname {
      display: flex;
      flex-direction: column;
      gap: 1px;
      min-width: 0;
      flex: 1;
    }
    .nm {
      font-weight: 600;
      line-height: 1.25;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      overflow-wrap: anywhere;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      column-gap: 10px;
      font-size: 12.5px;
      line-height: 1.35;
    }
    .amt {
      color: var(--ink-2);
      font-weight: 550;
      white-space: nowrap;
    }
    .hit {
      flex: none;
      width: 44px;
      height: 44px;
      margin-left: -6px;
      border: 0;
      background: none;
      padding: 0;
      display: grid;
      place-items: center;
      color: var(--ink);
    }
    .dot {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: var(--surface-2);
      display: grid;
      place-items: center;
    }
  `,
})
export class FoodCard {
  protected readonly i18n = inject(I18n);
  private readonly store = inject(PlateStore);

  readonly food = input.required<Food>();
  /** Amount the numbers are for; default = the food's default portion. */
  readonly amount = input<Amount | null>(null);
  /** Own title (favourite nickname) and emoji. */
  readonly label = input('');
  readonly emoji = input('');
  readonly canHide = input(false);
  readonly menu = input(false);
  /** Shows a × that drops this suggestion (Describe). */
  readonly dismissable = input(false);
  readonly open = output<void>();
  readonly add = output<void>();
  readonly hide = output<void>();
  readonly more = output<void>();
  readonly dismissed = output<void>();

  private readonly amt = computed(() => this.amount() ?? this.store.defaultFor(this.food()));
  protected readonly m = computed(() => macrosOf(this.food(), this.amt().grams));
  protected readonly title = computed(() => this.label() || this.store.foodName(this.food()));
  protected readonly emojiText = computed(() => this.emoji() || this.store.emoji(this.food()));
  protected readonly amountText = computed(() => {
    const f = this.food();
    const brand = f.source === 'off' && f.brand ? f.brand + ' · ' : '';
    return brand + this.store.amountText(f, this.amt());
  });
}
