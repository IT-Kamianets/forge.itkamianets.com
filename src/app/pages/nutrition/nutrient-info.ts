import { Injectable, inject } from '@angular/core';
import { groupColor, nutrientColor } from '../../core/colors';
import { DataService } from '../../core/data.service';
import { I18n } from '../../core/i18n.service';
import { MICROS, MICRO_GROUPS } from '../../core/micros';
import { LogEntry, MicroDef, Target, Text } from '../../core/models';

export const MACRO_KEYS = ['kcal', 'protein', 'fat', 'carbs'] as const;

/** Nutrients that only have a ceiling ("max X"): no target tick, the limit is what counts. */
export const UPPER_ONLY = new Set(['sugar', 'addedSugar', 'satFat', 'transFat', 'cholesterol', 'sodium', 'caffeine', 'alcohol']);

export type NutrientKind = 'macro' | 'micro' | 'derived';

export interface NutrientMeta {
  key: string;
  kind: NutrientKind;
  /** Raw unit: kcal, g, mg, µg, ml. */
  unit: string;
  name: Text;
  def?: MicroDef;
}

/** The goal of one nutrient on one day. `target` null = no goal (None, or a derived value). */
export interface NGoal {
  off: boolean;
  target: number | null;
  min: number | null;
  max: number | null;
  upper: boolean;
}

export const NET_CARBS = 'netCarbs';

const METAS: NutrientMeta[] = [
  { key: 'kcal', kind: 'macro', unit: 'kcal', name: { en: 'Calories', uk: 'Калорії' } },
  { key: 'protein', kind: 'macro', unit: 'g', name: { en: 'Protein', uk: 'Білки' } },
  { key: 'fat', kind: 'macro', unit: 'g', name: { en: 'Fat', uk: 'Жири' } },
  { key: 'carbs', kind: 'macro', unit: 'g', name: { en: 'Carbs', uk: 'Вуглеводи' } },
  { key: NET_CARBS, kind: 'derived', unit: 'g', name: { en: 'Net carbs', uk: 'Чисті вуглеводи' } },
  ...MICROS.map((def): NutrientMeta => ({ key: def.key, kind: 'micro', unit: def.unit, name: def.name, def })),
];
const BY_KEY = new Map(METAS.map((m) => [m.key, m]));

export interface NutritionSubgroup {
  id: string;
  title: string;
  keys: string[];
}

export interface NutritionGroup {
  id: string;
  title: string;
  keys: string[];
  /** Optional sub-sections inside the same card (e.g. essential vs non-essential amino acids). */
  subgroups?: NutritionSubgroup[];
  /** Marker colours of the group header: the three macros for the first group, else the category colour. */
  colors: string[];
}

const AMINO = MICROS.filter((m) => m.group === 'amino');

/** Groups of the nutrition detail page, in order. */
export const NUTRITION_GROUPS: NutritionGroup[] = [
  { id: 'macros', title: 'dash.grp.macros', keys: ['kcal', 'protein', 'fat', 'carbs'], colors: ['var(--protein)', 'var(--fat)', 'var(--carbs)'] },
  {
    id: 'amino',
    title: 'micro.group.amino',
    keys: AMINO.map((m) => m.key),
    subgroups: [
      { id: 'essential', title: 'dash.grp.aminoEssential', keys: AMINO.filter((m) => !m.noTarget).map((m) => m.key) },
      { id: 'nonessential', title: 'dash.grp.aminoNonEssential', keys: AMINO.filter((m) => m.noTarget).map((m) => m.key) },
    ],
    colors: [groupColor('amino')],
  },
  { id: 'carbs', title: 'dash.grp.carbs', keys: ['fiber', NET_CARBS, 'starch', 'sugar', 'addedSugar'], colors: [groupColor('carbs')] },
  { id: 'fats', title: 'dash.grp.fats', keys: MICROS.filter((m) => m.group === 'fats').map((m) => m.key), colors: [groupColor('fats')] },
  ...MICRO_GROUPS.filter((g) => g === 'vitamins' || g === 'minerals' || g === 'other').map((g) => ({
    id: g,
    title: 'micro.group.' + g,
    keys: MICROS.filter((m) => m.group === g).map((m) => m.key),
    colors: [groupColor(g)],
  })),
];

/** Everything the nutrition pages need to know about a nutrient: names, values, goals, number formats. */
@Injectable({ providedIn: 'root' })
export class NutrientInfo {
  private readonly data = inject(DataService);
  private readonly i18n = inject(I18n);

  readonly all = METAS;

  meta(key: string): NutrientMeta | undefined {
    return BY_KEY.get(key);
  }

  has(key: string): boolean {
    return BY_KEY.has(key);
  }

  isMacro(key: string): boolean {
    return (MACRO_KEYS as readonly string[]).includes(key);
  }

  /** Micronutrients are the ones with an editable goal. */
  isMicro(key: string): boolean {
    return BY_KEY.get(key)?.kind === 'micro';
  }

  name(key: string): string {
    const m = BY_KEY.get(key);
    if (!m) return key;
    return m.kind === 'macro' ? this.i18n.t('macro.' + key) : this.i18n.name(m.name);
  }

  unit(key: string): string {
    const m = BY_KEY.get(key);
    if (!m) return '';
    return m.unit === 'kcal' ? this.i18n.t('unit.kcal') : this.i18n.unit(m.unit);
  }

  /** Bar / accent colour: the macro's own, else its category's. */
  color(key: string): string {
    return nutrientColor(key);
  }

  // ---------- values ----------

  value(date: string, key: string): number {
    if (key === NET_CARBS) {
      const t = this.data.dayTotals(date).carbs;
      return Math.max(0, t - this.data.dayNutrient(date, 'fiber'));
    }
    if (this.isMacro(key)) return this.data.dayTotals(date)[key as 'kcal'];
    return this.data.dayNutrient(date, key);
  }

  /** What one entry gave of the nutrient; null = its food does not report it. */
  entryValue(e: LogEntry, key: string): number | null {
    if (key === NET_CARBS) {
      const c = this.data.entryNutrient(e, 'carbs');
      if (c === null) return null;
      return Math.max(0, c - (this.data.entryNutrient(e, 'fiber') ?? 0));
    }
    return this.data.entryNutrient(e, key);
  }

  // ---------- goals ----------

  goal(key: string, date: string): NGoal {
    const m = BY_KEY.get(key);
    if (!m || m.kind === 'derived') return { off: false, target: null, min: null, max: null, upper: false };
    if (m.kind === 'macro') return { off: false, target: this.data.targets(date)[key as 'kcal'], min: null, max: null, upper: false };
    return this.goalFrom(key, this.data.microTargets()[key], date);
  }

  /** Goal of a micronutrient from a (possibly draft) Target. */
  goalFrom(key: string, t: Target | undefined, date: string): NGoal {
    const def = BY_KEY.get(key)!.def!;
    const upper = UPPER_ONLY.has(key);
    const min = t?.min ?? def.min;
    const max = t?.max ?? def.max;
    if (t?.off || (!t && def.noTarget)) return { off: true, target: null, min, max, upper };
    let target = t ? this.data.targetFor(t, date) : def.target;
    if (upper && target <= 0) target = max;
    if (target <= 0) return { off: true, target: null, min, max, upper };
    return { off: false, target, min, max, upper };
  }

  /** Default goal of a micronutrient (what "Auto" means). */
  isAuto(key: string): boolean {
    const def = BY_KEY.get(key)?.def;
    const t = this.data.microTargets()[key];
    if (!def || !t) return true;
    // no recommended amount (non-essential amino acids): "Auto" means no target
    if (t.off) return !!def.noTarget;
    const same = (a: number, b: number) => Math.abs(a - b) < 1e-9;
    return (
      !t.perWeekday &&
      same(t.value, def.target) &&
      same(t.min ?? def.min, def.min) &&
      same(t.max ?? def.max, def.max)
    );
  }

  // ---------- formats ----------

  /** Compact amount: whole above 100, one decimal above 1, two below; no trailing zeros. */
  fmt(v: number, key = ''): string {
    const d = key === 'kcal' ? 0 : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 1 ? 1 : 2;
    return v.toLocaleString(this.i18n.locale(), { maximumFractionDigits: d });
  }

  /** "eaten / target unit"; a ceiling (sodium, sugars…) and no goal show just "eaten unit" — the bar's tick marks the limit. */
  line(key: string, eaten: number, g: NGoal): string {
    const u = this.unit(key);
    const e = this.fmt(eaten, key);
    if (g.off || g.target === null || g.target <= 0 || g.upper) return `${e} ${u}`;
    return `${e} / ${this.fmt(g.target, key)} ${u}`;
  }
}
