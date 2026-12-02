import { ChangeDetectionStrategy, Component, OnInit, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18n, TPipe } from '../../../core/i18n.service';
import { QuickItem } from '../../../core/models';
import { parseNum } from '../amount-picker';
import { EMPTY_QUICK, PlateStore, QuickForm } from './plate-store';

const KJ_TO_KCAL = 0.239;

/** Quick add: energy (kcal or kJ), macros, alcohol and a name, without a food from the base. Also edits quick diary entries. */
@Component({
  selector: 'app-quick-tab',
  imports: [TPipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="field">
      <span>{{ 'plate.quick.energy' | t }}</span>
      <div class="row" style="gap:8px">
        <input class="input num" inputmode="decimal" [ngModel]="f().energy" (ngModelChange)="set('energy', $event)" [placeholder]="f().kj ? '' : i18n.num(macroSum())" />
        <div class="seg unit-seg">
          <button [class.on]="!f().kj" (click)="setKj(false)">{{ 'unit.kcal' | t }}</button>
          <button [class.on]="f().kj" (click)="setKj(true)">kJ</button>
        </div>
      </div>
    </div>
    <p class="muted small sum">{{ 'plate.quick.sum' | t: { kcal: i18n.num(macroSum()) } }}</p>
    <div class="grid-3">
      @for (k of macroFields; track k) {
        <label class="field">
          <span>{{ 'macro.' + k | t }}, {{ 'unit.g' | t }}</span>
          <input class="input num" inputmode="decimal" [ngModel]="f()[k]" (ngModelChange)="set(k, $event)" />
        </label>
      }
    </div>
    <label class="field">
      <span>{{ 'plate.quick.alcohol' | t }}, {{ 'unit.g' | t }}</span>
      <input class="input num" inputmode="decimal" [ngModel]="f().alcohol" (ngModelChange)="set('alcohol', $event)" />
    </label>
    <label class="field">
      <span>{{ 'add.quickName' | t }}</span>
      <input class="input" [ngModel]="f().name" (ngModelChange)="set('name', $event)" [placeholder]="'plate.quick.default' | t" maxlength="100" />
    </label>
    @if (store.editId()) {
      <div class="grid-2">
        <button class="btn block" (click)="store.removeEditedEntry()">{{ 'common.delete' | t }}</button>
        <button class="btn primary block" [disabled]="!valid()" (click)="store.saveQuickEntry(item())">{{ 'common.done' | t }}</button>
      </div>
    } @else {
      <div class="grid-2">
        <button class="btn block" [disabled]="!valid()" (click)="toPlate()">{{ 'plate.add' | t }}</button>
        <button class="btn primary block" [disabled]="!valid()" (click)="log()">{{ 'add.logNow' | t }}</button>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      padding-top: 8px;
    }
    .unit-seg {
      flex: none;
      width: 130px;
    }
    .sum {
      margin: -4px 2px 12px;
    }
  `,
})
export class QuickTab implements OnInit {
  protected readonly store = inject(PlateStore);
  protected readonly i18n = inject(I18n);
  protected readonly macroFields = ['protein', 'fat', 'carbs'] as const;
  protected readonly f = this.store.quick;

  protected readonly macroSum = computed(() => {
    const f = this.f();
    return Math.round((parseNum(f.protein) ?? 0) * 4 + (parseNum(f.fat) ?? 0) * 9 + (parseNum(f.carbs) ?? 0) * 4 + (parseNum(f.alcohol) ?? 0) * 7);
  });

  /** Typed energy in kcal (kJ converted); the macro sum when the field is empty. */
  private readonly kcal = computed(() => {
    const f = this.f();
    const e = parseNum(f.energy);
    return e === null ? this.macroSum() : Math.round(f.kj ? e * KJ_TO_KCAL : e);
  });

  protected readonly valid = computed(() => !!this.f().name.trim() || this.kcal() > 0);

  protected readonly item = computed<QuickItem>(() => {
    const f = this.f();
    return {
      name: f.name.trim() || this.i18n.t('plate.quick.default'),
      kcal: this.kcal(),
      protein: parseNum(f.protein) ?? 0,
      fat: parseNum(f.fat) ?? 0,
      carbs: parseNum(f.carbs) ?? 0,
    };
  });

  ngOnInit() {
    const q = this.store.entry()?.quick;
    if (q) {
      const s = (n: number) => (n ? String(n) : '');
      this.store.quick.set({ ...EMPTY_QUICK, name: q.name, energy: s(q.kcal), protein: s(q.protein), fat: s(q.fat), carbs: s(q.carbs) });
    }
  }

  protected set(key: keyof QuickForm, value: string) {
    this.store.quick.update((f) => ({ ...f, [key]: value }));
  }

  protected setKj(kj: boolean) {
    const f = this.f();
    const e = parseNum(f.energy);
    // keep the same energy when switching the unit
    const energy = e === null || kj === f.kj ? f.energy : String(Math.round(kj ? e / KJ_TO_KCAL : e * KJ_TO_KCAL));
    this.store.quick.update((x) => ({ ...x, kj, energy }));
  }

  protected toPlate() {
    this.store.addQuick(this.item());
    this.store.quick.set({ ...EMPTY_QUICK });
  }

  protected log() {
    this.store.logWith(this.item());
  }
}
