import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Sheet } from '../../shared/sheet';
import { BODY_STYLES, DateStepper, fieldNum, parseDec } from './body-shared';

/** Add / edit one weigh-in: date stepper, weight, optional body fat, delete. */
@Component({
  selector: 'app-weight-sheet',
  imports: [Sheet, DateStepper, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-sheet [title]="(existing() ? 'bd.sc.edit' : 'bd.sc.add') | t" (closed)="closed.emit()">
      <app-date-stepper [(value)]="date" />
      <label class="field">
        <span>{{ 'bd.sc.weight' | t }}</span>
        <input class="input" inputmode="decimal" autocomplete="off" [placeholder]="placeholder()" [value]="kg()" (input)="kg.set($any($event.target).value)" />
      </label>
      <label class="field">
        <span>{{ 'bd.sc.bf' | t }}</span>
        <input class="input" inputmode="decimal" autocomplete="off" [value]="bf()" (input)="bf.set($any($event.target).value)" />
      </label>
      @if (error()) {
        <p class="err">{{ error() | t }}</p>
      }
      <div class="sheet-btns">
        <button class="btn primary block" (click)="save()">{{ 'common.save' | t }}</button>
        @if (existing()) {
          @if (!confirm()) {
            <button class="btn block" (click)="confirm.set(true)">{{ 'bd.sc.delete' | t }}</button>
          } @else {
            <button class="btn block" (click)="remove()">{{ 'bd.confirmDelete' | t }}</button>
          }
        }
      </div>
    </app-sheet>
  `,
  styles: BODY_STYLES,
})
export class WeightSheet {
  private readonly data = inject(DataService);
  private readonly i18n = inject(I18n);
  readonly initialDate = input<string>(this.data.today);
  readonly closed = output<void>();

  protected readonly date = signal(this.data.today);
  protected readonly kg = signal('');
  protected readonly bf = signal('');
  protected readonly error = signal('');
  protected readonly confirm = signal(false);
  private loaded = false;

  protected readonly existing = computed(() => this.data.weighIns().some((w) => w.date === this.date()));
  protected readonly placeholder = computed(() => {
    const w = this.data.weighIns().at(-1);
    return w ? fieldNum(w.kg, this.i18n.lang(), 1) : '';
  });

  constructor() {
    effect(() => {
      const d = this.initialDate();
      untracked(() => this.date.set(d));
    });
    effect(() => {
      const d = this.date();
      const w = this.data.weighIns().find((x) => x.date === d);
      untracked(() => {
        this.confirm.set(false);
        this.error.set('');
        if (w) {
          this.kg.set(fieldNum(w.kg, this.i18n.lang()));
          this.bf.set(w.bf !== undefined ? fieldNum(w.bf, this.i18n.lang()) : '');
          this.loaded = true;
        } else if (this.loaded) {
          this.kg.set('');
          this.bf.set('');
          this.loaded = false;
        }
      });
    });
  }

  protected save() {
    const kg = parseDec(this.kg());
    if (kg === null || kg <= 0) return this.error.set('bd.sc.errWeight');
    if (kg > 500) return this.error.set('bd.sc.errWeight');
    const bfText = this.bf().trim();
    const bf = bfText ? parseDec(bfText) : null;
    if (bfText && (bf === null || bf <= 0 || bf >= 100)) return this.error.set('bd.sc.errBf');
    this.data.weighIn(this.date(), Math.round(kg * 100) / 100, bf === null ? undefined : Math.round(bf * 10) / 10);
    this.closed.emit();
  }

  protected remove() {
    this.data.removeWeighIn(this.date());
    this.closed.emit();
  }
}
