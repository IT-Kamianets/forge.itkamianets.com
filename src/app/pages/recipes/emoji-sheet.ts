import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TPipe } from '../../core/i18n.service';
import { Sheet } from '../../shared/sheet';
import { FOOD_EMOJIS, firstGrapheme } from './util';

/** Emoji picker for recipes and own foods. "Auto" = pick from the name. */
@Component({
  selector: 'app-emoji-sheet',
  imports: [Sheet, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-sheet [title]="'recipe.emoji.title' | t" (closed)="closed.emit()">
      <div class="grid">
        @for (e of emojis; track e) {
          <button type="button" [class.on]="e === value()" (click)="picked.emit(e)" [attr.aria-label]="e">{{ e }}</button>
        }
      </div>
      <label class="own">
        <input class="input" [placeholder]="'recipe.emoji.own' | t" maxlength="12" (input)="own($event)" />
      </label>
      <button type="button" class="btn block" (click)="picked.emit('')">{{ 'recipe.emoji.auto' | t }}</button>
    </app-sheet>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 4px;
      margin-bottom: 12px;
      button {
        border: 0;
        background: var(--surface);
        border-radius: 12px;
        font-size: 26px;
        line-height: 1;
        padding: 8px 0;
        &.on {
          outline: 2px solid var(--ink);
        }
      }
    }
    .own {
      display: block;
      margin-bottom: 10px;
    }
  `,
})
export class EmojiSheet {
  readonly value = input('');
  readonly picked = output<string>();
  readonly closed = output<void>();
  protected readonly emojis = FOOD_EMOJIS;

  protected own(ev: Event) {
    const g = firstGrapheme((ev.target as HTMLInputElement).value);
    if (g) this.picked.emit(g);
  }
}
