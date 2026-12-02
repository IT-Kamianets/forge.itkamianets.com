import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DataService } from '../core/data.service';
import { BfMethod } from '../core/models';
import { TPipe } from '../core/i18n.service';

const METHODS: BfMethod[] = ['navy', 'manual'];

/** Where the main body fat comes from: «За формулою · Вручну» with one line saying what the numbers are made of. */
@Component({
  selector: 'app-bf-method',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="seg" role="group" [attr.aria-label]="'bd.bf.method' | t">
      @for (m of methods; track m) {
        <button type="button" [class.on]="data.bfMethod() === m" [attr.aria-pressed]="data.bfMethod() === m" (click)="data.bfMethod.set(m)">
          {{ 'bd.bf.' + m | t }}
        </button>
      }
    </div>
    <p class="muted small src">{{ source() | t }}</p>
  `,
  styles: `
    :host {
      display: block;
    }
    .seg button {
      min-height: 44px;
    }
    .src {
      margin: 8px 4px 0;
    }
  `,
})
export class BfMethodSwitch {
  protected readonly data = inject(DataService);
  protected readonly methods = METHODS;
  protected readonly source = computed(() =>
    this.data.bfMethod() === 'manual' ? 'bd.bf.srcManual' : this.data.profile().sex === 'male' ? 'bd.bf.srcNavyM' : 'bd.bf.srcNavyF',
  );
}
