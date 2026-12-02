import { signal } from '@angular/core';
import { uid } from '../../core/data.service';
import { draftEmoji } from '../../core/foods.service';
import { MICROS } from '../../core/micros';
import { Food, Nutrients, Portion, Text } from '../../core/models';
import { SERVING, numText, parseNum, round3 } from '../recipes/util';

/** What the typed nutrition values are for. */
export type Basis = 'serving' | 'g' | 'ml';

export const KJ_PER_KCAL = 4.184;

/** Fields shown directly (the rest of MICROS sit behind "Detail"). */
export const MAIN_KEYS = ['kcal', 'protein', 'fat', 'satFat', 'carbs', 'fiber', 'sugar'] as const;
const KNOWN = new Set<string>([...MAIN_KEYS, ...MICROS.map((m) => m.key)]);

/**
 * Editable state of an own food (wizard and single-page form share it).
 * Text fields hold what the user typed; `toFood()` converts everything to per 100 g / 100 ml.
 */
export class FoodForm {
  readonly emoji = signal('');
  readonly name = signal('');
  readonly brand = signal('');
  readonly barcode = signal('');
  readonly basis = signal<Basis>('g');
  readonly portionG = signal('');
  readonly portionQty = signal('1');
  readonly portionName = signal('');
  readonly energyUnit = signal<'kcal' | 'kj'>('kcal');
  readonly vals = signal<Record<string, string>>({});

  /** Food this form was filled from (edit or copy). */
  base?: Food;
  /** Name the form started with, per language (kept when the user does not change it). */
  baseName?: Text;
  /** Portions after the first one (not editable here, kept). */
  private extra: Portion[] = [];

  constructor(private readonly uk: () => boolean) {}

  setVal(key: string, text: string) {
    this.vals.update((v) => ({ ...v, [key]: text }));
  }

  /** The name as it will be saved (both languages, or the kept translation of an unchanged name). */
  private nameText(): Text {
    const nm = this.name().trim();
    const lang = this.uk() ? 'uk' : 'en';
    return this.baseName && this.baseName[lang] === nm ? this.baseName : { en: nm, uk: nm };
  }

  autoEmoji(): string {
    return draftEmoji(this.nameText());
  }

  /** Change the energy unit and convert the typed value. */
  setEnergyUnit(u: 'kcal' | 'kj') {
    if (u === this.energyUnit()) return;
    const cur = parseNum(this.vals()['kcal']);
    this.energyUnit.set(u);
    if (cur !== null) this.setVal('kcal', numText(Math.round(u === 'kj' ? cur * KJ_PER_KCAL : cur / KJ_PER_KCAL), this.uk()));
  }

  /** Fill from an existing food. `copy` = a new own food made from it. */
  fill(food: Food, copy: boolean) {
    const uk = this.uk();
    this.base = food;
    this.baseName = copy ? { en: food.name.en + ' (copy)', uk: food.name.uk + ' (копія)' } : food.name;
    this.name.set(this.baseName[uk ? 'uk' : 'en']);
    this.emoji.set(food.emoji ?? '');
    this.brand.set(food.brand ?? '');
    this.barcode.set(food.barcode ?? '');
    this.basis.set(food.liquid ? 'ml' : 'g');
    const p = food.portions[0];
    this.portionG.set(p ? numText(p.g, uk) : '');
    this.portionQty.set(p ? numText(p.amount, uk) : '1');
    const defaultLabel = p && p.label.en === SERVING.en;
    this.portionName.set(p && !defaultLabel ? p.label[uk ? 'uk' : 'en'] : '');
    this.extra = food.portions.slice(1);
    const vals: Record<string, string> = {};
    for (const k of KNOWN) {
      const v = food.n[k];
      if (v !== null && v !== undefined) vals[k] = numText(v, uk);
    }
    this.vals.set(vals);
    this.energyUnit.set('kcal');
  }

  /** Does any detail (micronutrient) field have a value? */
  hasDetail(): boolean {
    const main = new Set<string>(MAIN_KEYS);
    return Object.entries(this.vals()).some(([k, v]) => !main.has(k) && v.trim() !== '');
  }

  // ---------- checks ----------

  portionWeight(): number | null {
    const g = parseNum(this.portionG());
    return g && g > 0 ? g : null;
  }

  valid(): boolean {
    return !!this.name().trim() && (this.basis() !== 'serving' || this.portionWeight() !== null);
  }

  /** The two basics (name; portion weight when values are per serving). */
  generalOk(): boolean {
    return !!this.name().trim();
  }

  servingOk(): boolean {
    return this.basis() !== 'serving' || this.portionWeight() !== null;
  }

  /** kcal worked out from the macros typed so far (4/9/4), for the energy placeholder. */
  kcalFromMacros(): number | null {
    const p = parseNum(this.vals()['protein']);
    const f = parseNum(this.vals()['fat']);
    const c = parseNum(this.vals()['carbs']);
    if (p === null && f === null && c === null) return null;
    const kcal = (p ?? 0) * 4 + (f ?? 0) * 9 + (c ?? 0) * 4;
    return this.energyUnit() === 'kj' ? kcal * KJ_PER_KCAL : kcal;
  }

  /** Stable text of everything typed, to tell whether the form changed. */
  snapshot(): string {
    return JSON.stringify([
      this.emoji(), this.name(), this.brand(), this.barcode(), this.basis(), this.portionG(),
      this.portionQty(), this.portionName(), this.energyUnit(), this.vals(),
    ]);
  }

  // ---------- result ----------

  portion(): Portion | null {
    const g = this.portionWeight();
    if (!g) return null;
    const nm = this.portionName().trim();
    return { g, amount: parseNum(this.portionQty()) || 1, label: nm ? { en: nm, uk: nm } : SERVING };
  }

  /** Build the food: values per 100 g (or 100 ml). */
  toFood(mode: 'new' | 'edit' | 'copy'): Food {
    const factor = this.basis() === 'serving' ? 100 / (this.portionWeight() || 100) : 1;
    const out: Nutrients = mode === 'edit' || mode === 'copy' ? { ...(this.base?.n ?? {}) } : {};
    const conv = (k: string): number | null => {
      const v = parseNum(this.vals()[k]);
      return v === null ? null : v * factor;
    };
    for (const k of KNOWN) out[k] = conv(k);
    const p = out['protein'] ?? 0;
    const f = out['fat'] ?? 0;
    const c = out['carbs'] ?? 0;
    const kcalTyped = conv('kcal');
    const kcal = kcalTyped === null ? p * 4 + f * 9 + c * 4 : this.energyUnit() === 'kj' ? kcalTyped / KJ_PER_KCAL : kcalTyped;
    out['kcal'] = kcal;
    out['protein'] = p;
    out['fat'] = f;
    out['carbs'] = c;
    for (const k of Object.keys(out)) if (out[k] !== null) out[k] = round3(out[k] as number);

    const name = this.nameText();
    const portion = this.portion();
    const portions = [...(portion ? [portion] : []), ...this.extra];
    const now = new Date().toISOString();
    const food: Food = {
      ...(mode === 'edit' ? this.base : { category: this.base?.category }),
      id: mode === 'edit' && this.base ? this.base.id : 'mine-' + uid(),
      name,
      source: 'mine',
      brand: this.brand().trim() || undefined,
      barcode: this.barcode().trim() || undefined,
      n: out,
      portions,
      emoji: this.emoji() || undefined,
      liquid: this.basis() === 'ml' || undefined,
      createdAt: mode === 'edit' ? (this.base?.createdAt ?? now) : now,
      copiedFrom: mode === 'copy' ? this.base?.id : this.base?.copiedFrom,
    };
    return food;
  }
}
