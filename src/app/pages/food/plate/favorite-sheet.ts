import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { foodEmoji } from '../../../core/foods.service';
import { TPipe } from '../../../core/i18n.service';
import { Food } from '../../../core/models';
import { Sheet } from '../../../shared/sheet';
import { Amount } from '../amount-picker';
import { PlateStore } from './plate-store';

const EMOJIS = Array.from(
  '🍎🍌🍊🍋🍇🍓🫐🍑🍐🍉🥑🥕🥦🥬🍅🥒🌽🥔🧅🍄🥜🫘🍞🥐🥪🍔🍕🌮🍝🍚🥣🍲🥘🍳🥚🧀🥛🧈🍗🥩🥓🍖🐟🍤🍫🍰🍪🍦🍯☕🍵🧃🥤🍷🍺💪🍽️',
);

/** "Add to favourites": emoji, nickname (≤100), preset amount. For a food that is already a favourite it offers removal. */
@Component({
  selector: 'app-favorite-sheet',
  imports: [Sheet, FormsModule, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (existing().length && !adding()) {
      <app-sheet [title]="'plate.fav.title' | t" (closed)="closed.emit()">
        @for (f of existing(); track f.id) {
          <div class="spread erow">
            <span class="en">{{ f.emoji || emojiAuto() }} {{ f.nickname || store.foodName(food()) }}</span>
            <button class="btn" (click)="remove(f.id)">{{ 'plate.removeFav' | t }}</button>
          </div>
        }
        <button class="btn block" style="margin-top:12px" (click)="adding.set(true)">{{ 'plate.fav.another' | t }}</button>
      </app-sheet>
    } @else {
      <app-sheet [title]="'plate.fav.add' | t" (closed)="closed.emit()">
        <div class="head">
          <span class="big">{{ emoji() }}</span>
          <label class="field" style="flex:1;margin:0">
            <span>{{ 'plate.fav.nick' | t }}</span>
            <input class="input" maxlength="100" [ngModel]="nick()" (ngModelChange)="nick.set($event)" />
          </label>
        </div>
        <div class="muted small count num">{{ nick().length }}/100</div>
        <div class="grid">
          @for (e of emojis; track e) {
            <button class="e" [class.on]="e === emoji()" (click)="emoji.set(e)">{{ e }}</button>
          }
        </div>
        <p class="muted small">{{ 'plate.fav.serving' | t }}: <b>{{ store.amountText(food(), amount()) }}</b></p>
        <button class="btn primary block" [disabled]="!nick().trim()" (click)="save()">{{ 'plate.fav.save' | t }}</button>
      </app-sheet>
    }
  `,
  styles: `
    .head {
      display: flex;
      align-items: flex-end;
      gap: 12px;
    }
    .big {
      font-size: 38px;
      width: 60px;
      height: 60px;
      border-radius: 16px;
      background: var(--surface);
      display: grid;
      place-items: center;
    }
    .count {
      text-align: right;
      margin: 2px 2px 8px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(8, 1fr);
      gap: 4px;
      margin-bottom: 12px;
    }
    .e {
      border: 0;
      background: none;
      border-radius: 10px;
      font-size: 22px;
      padding: 5px 0;
    }
    .e.on {
      background: var(--surface);
      box-shadow: inset 0 0 0 2px var(--ink);
    }
    .erow {
      padding: 6px 0;
    }
    .en {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class FavoriteSheet implements OnInit {
  protected readonly store = inject(PlateStore);

  readonly food = input.required<Food>();
  readonly amount = input.required<Amount>();
  readonly closed = output<void>();

  protected readonly emojis = EMOJIS;
  protected readonly adding = signal(false);
  protected readonly emojiAuto = computed(() => foodEmoji(this.food()));
  protected readonly existing = computed(() => this.store.data.favorites().filter((f) => f.foodId === this.food().id));
  protected readonly nick = signal('');
  protected readonly emoji = signal('');

  ngOnInit() {
    this.nick.set(this.store.foodName(this.food()).slice(0, 100));
    this.emoji.set(this.emojiAuto());
  }

  protected save() {
    const f = this.food();
    if (f.source === 'off') this.store.data.saveFood(f);
    this.store.data.addFavorite({
      foodId: f.id,
      nickname: this.nick().trim(),
      emoji: this.emoji() === this.emojiAuto() ? undefined : this.emoji(),
      grams: Math.round(this.amount().grams * 10) / 10,
      unit: this.amount().unit,
    });
    this.closed.emit();
  }

  protected remove(id: string) {
    this.store.data.removeFavorite(id);
    if (this.existing().length <= 1) this.closed.emit();
  }
}
