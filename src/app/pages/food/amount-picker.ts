import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, output, signal, untracked, viewChild } from '@angular/core';
import { I18n } from '../../core/i18n.service';
import { Food, Text } from '../../core/models';
import { Numpad, NumpadMacro, NumpadMode, NumpadUnit } from '../../shared/numpad';

export interface Amount {
  grams: number;
  unit?: { amount: number; label: Text };
}

/** "large (8" to 8-7/8" long)" → "large"; the long label stays when the short ones would be the same. */
export function shortPortion(label: string): string {
  const s = label.replace(/\s*\([^)]*\)?/g, '').replace(/\s+/g, ' ').trim();
  return s || label;
}

/** Volumes and weights come after things you count (egg, slice, medium banana). */
function portionRank(en: string): number {
  if (/\b(cup|cups|tbsp|tsp|fl oz|quart|pint|gallon|liter|litre|ml|oz|lb|dash|pinch|drop|nlea)\b/i.test(en)) return 2;
  if (/\bmedium\b/i.test(en)) return 0;
  return 1;
}

/**
 * Units of a food for the numpad: grams (ml for drinks) first, then its own portions, the countable ones (medium, large,
 * slice, piece) before cups and spoons. Ids keep the index in `food.portions`.
 */
export function padUnits(food: Food, i18n: I18n): NumpadUnit[] {
  const cut = (s: string) => (s.length > 22 ? s.slice(0, 21) + '…' : s);
  const full = food.portions.map((p) => i18n.name(p.label));
  const short = full.map(shortPortion);
  // countable portions: the medium one first, then the others by how far they are from it
  const medium = food.portions.find((p) => /\bmedium\b/i.test(p.label.en));
  const ref = medium ? medium.g / medium.amount : 0;
  const per = (i: number) => food.portions[i].g / food.portions[i].amount;
  const rows = food.portions
    .map((p, i) => ({ i, rank: portionRank(p.label.en), far: ref ? Math.abs(per(i) - ref) : 0 }))
    .sort((a, b) => a.rank - b.rank || (a.rank === 1 ? a.far - b.far : 0) || a.i - b.i)
    .map(({ i }) => ({ id: 'p' + i, label: cut(short.filter((x) => x === short[i]).length > 1 ? full[i] : short[i]) }));
  return [{ id: 'g', label: i18n.t(food.liquid ? 'plate.ml' : 'unit.g') }, ...rows];
}

/**
 * Numpad that edits the amount of one food: type a quantity in grams / a portion, or (reverse mode) type how many
 * kcal / protein / fat / carbs you want and the grams are worked out. The first key replaces the shown number.
 */
@Component({
  selector: 'app-amount-pad',
  imports: [Numpad],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-numpad
      [value]="value()"
      (valueChange)="onValue($event)"
      [unit]="unit()"
      (unitChange)="onUnit($event)"
      [mode]="mode()"
      (modeChange)="onMode($event)"
      [macro]="macro()"
      (macroChange)="onMacro($event)"
      [units]="units()"
      [primaryLabel]="primaryLabel()"
      [secondaryLabel]="secondaryLabel()"
      [keyboard]="keyboard()"
      [note]="reading()"
      [hint]="hint()"
      (primary)="primary.emit()"
      (secondary)="secondary.emit()"
      (hide)="hide.emit()"
    />
  `,
  styles: `
    :host {
      display: block;
    }
  `,
})
export class AmountPad {
  private readonly i18n = inject(I18n);
  readonly food = input.required<Food>();
  readonly amount = model<Amount>({ grams: 100 });
  readonly primaryLabel = input('OK');
  readonly secondaryLabel = input('');
  readonly keyboard = input(true);
  readonly primary = output<void>();
  readonly secondary = output<void>();
  readonly hide = output<void>();

  private readonly pad = viewChild(Numpad);
  protected readonly units = computed(() => padUnits(this.food(), this.i18n));
  protected readonly value = signal('');
  protected readonly unit = signal('g');
  protected readonly mode = signal<NumpadMode>('standard');
  protected readonly macro = signal<NumpadMacro>('kcal');

  private fresh = true;
  private skipEmpty = false;
  private last: Amount | null = null;

  /** Explains the reverse mode until something is typed. */
  protected readonly hint = computed(() => (this.mode() === 'reverse' && !this.value() ? this.i18n.t('plate.pad.hint') : ''));

  /** What the numpad shows beside the number: the grams a portion or a macro amount comes to. */
  protected readonly reading = computed(() => {
    if (this.mode() === 'reverse' && !this.value()) return '';
    const a = this.amount();
    const u = this.unit();
    const g = `${this.i18n.num(a.grams, a.grams < 10 ? 1 : 0)} ${this.i18n.t(this.food().liquid ? 'plate.ml' : 'unit.g')}`;
    if (this.mode() === 'reverse') return `= ${u === 'g' || !a.unit ? g : `${this.i18n.num(a.unit.amount, 2)} × ${shortPortion(this.i18n.name(a.unit.label))} (${g})`}`;
    return u === 'g' || !a.unit ? '' : `= ${g}`;
  });

  constructor() {
    // amount changed from outside (new food, other plate item): show it in the keyboard
    effect(() => {
      const a = this.amount();
      this.food();
      untracked(() => {
        if (a !== this.last) this.show(a);
      });
    });
  }

  private portionIndex(a: Amount): number {
    const i = a.unit ? this.food().portions.findIndex((p) => p.label.en === a.unit!.label.en) : -1;
    return i;
  }

  private gramsPer(i: number): number {
    const p = this.food().portions[i];
    return p.g / p.amount;
  }

  private show(a: Amount) {
    const i = this.portionIndex(a);
    this.mode.set('standard');
    this.unit.set(i < 0 ? 'g' : 'p' + i);
    this.setText(a.grams > 0 ? this.qtyText(i < 0 ? a.grams : a.unit!.amount) : '');
    this.fresh = true;
  }

  private qtyText(q: number): string {
    return String(+q.toFixed(2));
  }

  private setText(v: string) {
    this.value.set(v);
    this.pad()?.value.set(v);
  }

  private emit(a: Amount) {
    this.last = { ...a, grams: Math.round(a.grams * 1000) / 1000 };
    this.amount.set(this.last);
  }

  private fromGrams(grams: number): Amount {
    const u = this.unit();
    if (u === 'g') return { grams };
    const i = +u.slice(1);
    return { grams, unit: { amount: grams / this.gramsPer(i), label: this.food().portions[i].label } };
  }

  private recompute() {
    const v = parseFloat(this.value());
    if (this.mode() === 'standard') {
      const q = isFinite(v) ? v : 0;
      const u = this.unit();
      this.emit(u === 'g' ? { grams: q } : this.fromGrams(q * this.gramsPer(+u.slice(1))));
      return;
    }
    if (!isFinite(v)) return;
    const per100 = this.food().n[this.macro()] ?? 0;
    this.emit(this.fromGrams(per100 > 0 ? (v * 100) / per100 : 0));
  }

  protected onValue(v: string) {
    const prev = this.value();
    if (this.skipEmpty && v === '') {
      this.skipEmpty = false;
      if (this.mode() === 'standard') this.show(this.amount());
      else this.value.set('');
      return;
    }
    if (this.fresh && v.length > prev.length && v.startsWith(prev)) {
      v = v.slice(prev.length);
      if (v.startsWith('.')) v = '0' + v;
    }
    this.fresh = false;
    this.setText(v);
    this.recompute();
  }

  protected onMode(m: NumpadMode) {
    this.mode.set(m);
    this.skipEmpty = true;
    queueMicrotask(() => (this.skipEmpty = false));
  }

  protected onMacro(m: NumpadMacro) {
    this.macro.set(m);
    this.skipEmpty = true;
    queueMicrotask(() => (this.skipEmpty = false));
  }

  protected onUnit(u: string) {
    this.unit.set(u);
    const a = this.fromGrams(this.amount().grams);
    this.emit(a);
    if (this.mode() === 'standard') this.show(a);
  }
}

/** Accepts both "1,5" and "1.5". */
export function parseNum(text: string | number | null | undefined): number | null {
  if (text === null || text === undefined) return null;
  const v = parseFloat(String(text).replace(',', '.'));
  return isFinite(v) && v >= 0 ? v : null;
}
