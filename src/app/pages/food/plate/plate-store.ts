import { Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DataService, ZERO, addDays, defaultMeals, mealForHour, uid } from '../../../core/data.service';
import { ParsedItem } from '../../../core/describe';
import { foodEmoji } from '../../../core/foods.service';
import { I18n } from '../../../core/i18n.service';
import { Food, LogEntry, Macros, QuickItem } from '../../../core/models';
import { UiService } from '../../../core/ui.service';
import { Amount, shortPortion } from '../amount-picker';

export type Tab = 'search' | 'describe' | 'scan' | 'quick' | 'library';
export type LibSeg = 'recipes' | 'foods' | 'favorites';
export type MacroKey = 'kcal' | 'protein' | 'fat' | 'carbs';
export const MACRO_KEYS: MacroKey[] = ['kcal', 'protein', 'fat', 'carbs'];

/** One thing on the plate: a food with an amount, or a quick-add item. */
export interface PlateItem {
  key: string;
  food?: Food;
  quick?: QuickItem;
  amount: Amount;
}

/** The food open in the configurator: a new item, a plate item being changed, or a diary entry being edited. */
export interface Draft {
  mode: 'new' | 'plate' | 'entry';
  food: Food;
  amount: Amount;
  /** Plate item key (mode "plate"). */
  key?: string;
  /** Entry clock time "HH:mm" (mode "entry"). */
  time?: string;
}

export interface DescribeGroup {
  item: ParsedItem;
  /** Matches, best first. */
  cands: { food: Food; amount: Amount }[];
  /** Key of the plate item the best match was put on (null: nothing found, or taken off the plate). */
  plateKey: string | null;
}

export interface QuickForm {
  name: string;
  energy: string;
  kj: boolean;
  protein: string;
  fat: string;
  carbs: string;
  alcohol: string;
}

export const EMPTY_QUICK: QuickForm = { name: '', energy: '', kj: false, protein: '', fat: '', carbs: '', alcohol: '' };

// ---------- pure helpers ----------

export function macrosOf(f: Food, grams: number): Macros {
  const k = grams / 100;
  return { kcal: (f.n['kcal'] ?? 0) * k, protein: (f.n['protein'] ?? 0) * k, carbs: (f.n['carbs'] ?? 0) * k, fat: (f.n['fat'] ?? 0) * k };
}

export function itemMacros(it: PlateItem): Macros {
  return it.food ? macrosOf(it.food, it.amount.grams) : { kcal: it.quick!.kcal, protein: it.quick!.protein, carbs: it.quick!.carbs, fat: it.quick!.fat };
}

export function minus(a: Macros, b: Macros): Macros {
  return { kcal: a.kcal - b.kcal, protein: a.protein - b.protein, carbs: a.carbs - b.carbs, fat: a.fat - b.fat };
}

/** Nutrient totals of a list of amounts; null when none of them reports the nutrient. */
export function nutrientTotals(list: { food?: Food; quick?: QuickItem; grams: number }[]): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const it of list) {
    const keys = it.food ? Object.keys(it.food.n) : MACRO_KEYS;
    for (const k of keys) {
      const v = it.food ? it.food.n[k] : (it.quick as unknown as Record<string, number>)[k];
      if (v === null || v === undefined) continue;
      out[k] = (out[k] ?? 0) + (it.food ? (v * it.grams) / 100 : v);
    }
  }
  for (const k of MACRO_KEYS) out[k] ??= 0;
  return out;
}

/** Foods logged most often within an hour of the given hour (all days), best first. */
export function foodsAroundHour(data: DataService, hour: number, limit: number): Food[] {
  const hidden = new Set(data.hiddenHistory());
  const count = new Map<string, number>();
  for (const day of Object.values(data.logs())) {
    for (const e of day.entries) {
      if (!e.foodId || hidden.has(e.foodId)) continue;
      const d = Math.min(Math.abs(e.hour - hour), 24 - Math.abs(e.hour - hour));
      if (d <= 1) count.set(e.foodId, (count.get(e.foodId) ?? 0) + 1);
    }
  }
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => data.food(id))
    .filter((f): f is Food => !!f)
    .slice(0, limit);
}

/** What the add-to-plate overlay is doing; one instance per open overlay. */
@Injectable()
export class PlateStore implements OnDestroy {
  readonly data = inject(DataService);
  readonly i18n = inject(I18n);
  private readonly router = inject(Router);
  private readonly ui = inject(UiService);

  /** Set by the overlay: how to close it and tell the diary which day was logged and the ids of the new entries. */
  host = { close: () => {}, logged: (_date: string, _ids: string[]) => {} };

  readonly date = signal(this.data.today);
  readonly hour = signal(new Date().getHours());
  readonly mealId = signal<string | null>(null);
  readonly tab = signal<Tab>('search');
  readonly view = signal<'add' | 'plate'>('add');
  readonly query = signal('');
  readonly plate = signal<PlateItem[]>([]);
  readonly draft = signal<Draft | null>(null);
  readonly libSeg = signal<LibSeg>('foods');
  /** Entry id when the overlay was opened to edit a diary entry. */
  readonly editId = signal<string | null>(null);
  readonly bump = signal(0);
  readonly toast = signal<{ text: string; undo?: () => void } | null>(null);
  readonly confirmClose = signal(false);
  readonly dateSheet = signal(false);
  readonly timeSheet = signal(false);
  readonly favSheet = signal<{ food: Food; amount: Amount } | null>(null);
  /** Describe: the group whose match is being replaced. */
  readonly replaceSheet = signal<DescribeGroup | null>(null);
  /** The numpad of the configurator is showing / the plate item whose amount is being typed (Escape hides these first). */
  readonly padOpen = signal(false);
  readonly plateEditKey = signal<string | null>(null);

  // state that survives switching tabs
  readonly descText = signal('');
  readonly descGroups = signal<DescribeGroup[] | null>(null);
  readonly descError = signal('');
  readonly quick = signal<QuickForm>({ ...EMPTY_QUICK });

  private logged = false;
  private toastTimer?: ReturnType<typeof setTimeout>;

  ngOnDestroy() {
    clearTimeout(this.toastTimer);
  }

  // ---------- numbers ----------

  readonly targets = computed(() => this.data.targets(this.date()));
  readonly entry = computed<LogEntry | undefined>(() => {
    const id = this.editId();
    return id ? this.data.day(this.date()).entries.find((e) => e.id === id) : undefined;
  });
  /** Eaten that day, without the entry being edited. */
  readonly dayEaten = computed(() => {
    const total = this.data.dayTotals(this.date());
    const e = this.entry();
    return e ? minus(total, this.data.entryMacros(e)) : total;
  });
  readonly plateTotals = computed(() => this.data.sum(this.plate().map(itemMacros)));
  /** Plate without the item that is open in the configurator. */
  readonly otherPlate = computed(() => {
    const d = this.draft();
    return d?.mode === 'plate' ? this.data.sum(this.plate().filter((p) => p.key !== d.key).map(itemMacros)) : this.plateTotals();
  });
  readonly draftMacros = computed(() => {
    const d = this.draft();
    return d ? macrosOf(d.food, d.amount.grams) : ZERO;
  });

  // ---------- text ----------

  readonly dayLabel = computed(() => {
    const d = this.date();
    if (d === this.data.today) return this.i18n.t('pick.today');
    if (d === addDays(this.data.today, -1)) return this.i18n.t('pick.yesterday');
    if (d === addDays(this.data.today, 1)) return this.i18n.t('pick.tomorrow');
    return this.i18n.date(d, { weekday: 'short', day: 'numeric', month: 'short' });
  });
  readonly hourLabel = computed(() => `${String(this.hour()).padStart(2, '0')}:00`);

  readonly isMeals = computed(() => this.data.timeline().layout === 'meals');

  readonly mealOptions = computed(() => {
    const list = this.data.timeline().meals ?? defaultMeals();
    const active = list.filter((m) => m.enabled);
    const pool = active.length ? active : list;
    return pool.map((m) => ({
      id: m.id,
      label: typeof m.name === 'string' ? m.name : this.i18n.name(m.name),
      hour: m.hour,
    }));
  });

  readonly activeMealId = computed(() => {
    if (!this.isMeals()) return null;
    const list = this.data.timeline().meals ?? defaultMeals();
    const explicit = this.mealId();
    if (explicit && list.some((m) => m.id === explicit)) return explicit;
    return mealForHour(this.hour(), list);
  });

  /** Top bar slot label: meal name in Meals mode, "HH:00" in Timeline mode. */
  readonly slotLabel = computed(() => {
    if (!this.isMeals()) return this.hourLabel();
    const id = this.activeMealId();
    const list = this.data.timeline().meals ?? defaultMeals();
    const m = list.find((x) => x.id === id);
    if (!m) return this.hourLabel();
    return typeof m.name === 'string' ? m.name : this.i18n.name(m.name);
  });

  emoji(f: Food): string {
    return foodEmoji(f);
  }

  foodName(f: Food): string {
    return this.data.foodsDb.displayName(f, this.i18n.lang());
  }

  fmt(n: number): string {
    const r = Math.round(n * 10) / 10;
    return this.i18n.num(r, Number.isInteger(r) ? 0 : 1);
  }

  baseUnit(f: Food): string {
    return this.i18n.t(f.liquid ? 'plate.ml' : 'unit.g');
  }

  /** Number and unit of an amount: "150" "g" or "1,5" "cup". */
  amountParts(f: Food | undefined, a: Amount): { n: string; u: string } {
    if (a.unit && f) return { n: this.fmt(a.unit.amount), u: shortPortion(this.i18n.name(a.unit.label)) };
    return { n: this.fmt(a.grams), u: f ? this.baseUnit(f) : this.i18n.t('unit.g') };
  }

  /** Grams first: "126 g · 1 serving", or just "150 g". */
  amountText(f: Food, a: Amount): string {
    const p = this.amountParts(f, a);
    return a.unit ? `${this.fmt(a.grams)} ${this.baseUnit(f)} · ${p.n} ${p.u}` : `${p.n} ${p.u}`;
  }

  showToast(text: string, undo?: () => void) {
    clearTimeout(this.toastTimer);
    this.toast.set({ text, undo });
    this.toastTimer = setTimeout(() => this.toast.set(null), 4500);
  }

  // ---------- plate ----------

  /** The amount last logged of this food, else 100 g (USDA portion sizes are too uneven to pick one by default). */
  defaultFor(food: Food): Amount {
    return this.data.lastAmounts().get(food.id) ?? { grams: 100 };
  }


  addToPlate(food: Food, amount: Amount = this.defaultFor(food)) {
    this.plate.update((p) => [...p, { key: uid(), food, amount }]);
    this.bump.update((b) => b + 1);
  }

  addQuick(q: QuickItem) {
    this.plate.update((p) => [...p, { key: uid(), quick: q, amount: { grams: 0 } }]);
    this.bump.update((b) => b + 1);
  }

  removeItem(key: string) {
    this.plate.update((p) => p.filter((x) => x.key !== key));
  }

  setItemAmount(key: string, amount: Amount) {
    this.plate.update((p) => p.map((x) => (x.key === key ? { ...x, amount } : x)));
  }

  /** Another food in the same place on the plate (Describe → Replace). */
  replaceItem(key: string, food: Food, amount: Amount) {
    this.plate.update((p) => p.map((x) => (x.key === key ? { ...x, food, amount } : x)));
  }

  /** Put a food on the plate and return the key of the new item. */
  placeOnPlate(food: Food, amount: Amount): string {
    const key = uid();
    this.plate.update((p) => [...p, { key, food, amount }]);
    this.bump.update((b) => b + 1);
    return key;
  }

  /** Replace a recipe on the plate by its ingredients, scaled to the amount on the plate. */
  explodeRecipe(food: Food, amount: Amount, replaceKey?: string) {
    const r = food.recipe;
    if (!r) return;
    const total = r.cookedGrams || r.ingredients.reduce((s, i) => s + i.grams, 0) || 1;
    const k = amount.grams / total;
    const parts: PlateItem[] = [];
    for (const i of r.ingredients) {
      const f = this.data.food(i.foodId);
      if (f) parts.push({ key: uid(), food: f, amount: { grams: Math.round(i.grams * k * 10) / 10 } });
    }
    this.plate.update((p) => {
      const at = replaceKey ? p.findIndex((x) => x.key === replaceKey) : -1;
      const rest = p.filter((x) => x.key !== replaceKey);
      return at < 0 ? [...rest, ...parts] : [...rest.slice(0, at), ...parts, ...rest.slice(at)];
    });
    this.bump.update((b) => b + 1);
  }

  // ---------- configurator ----------

  openFood(food: Food, amount: Amount = this.defaultFor(food)) {
    this.draft.set({ mode: 'new', food, amount });
  }

  openPlateItem(item: PlateItem) {
    if (item.food) this.draft.set({ mode: 'plate', food: item.food, amount: item.amount, key: item.key });
  }

  setDraftAmount(amount: Amount) {
    this.draft.update((d) => (d ? { ...d, amount } : d));
  }

  /** "Add" / "Done" in the configurator. */
  commitDraft() {
    const d = this.draft();
    if (!d || !(d.amount.grams > 0)) return;
    if (d.mode === 'new') this.addToPlate(d.food, d.amount);
    else if (d.mode === 'plate') this.setItemAmount(d.key!, d.amount);
    else return this.saveEntry();
    this.draft.set(null);
  }

  private saveEntry() {
    const d = this.draft();
    const id = this.editId();
    if (!d || !id) return;
    const time = d.time ?? '12:00';
    this.data.updateEntry(this.date(), id, {
      grams: Math.round(d.amount.grams * 10) / 10,
      unit: d.amount.unit,
      hour: +time.slice(0, 2),
      time,
    });
    this.finish(this.date(), []);
  }

  saveQuickEntry(q: QuickItem) {
    const id = this.editId();
    if (!id) return;
    this.data.updateEntry(this.date(), id, { quick: q });
    this.finish(this.date(), []);
  }

  removeEditedEntry() {
    const id = this.editId();
    if (!id) return;
    this.data.removeEntries(this.date(), [id]);
    this.finish(this.date(), []);
  }

  duplicateEditedEntry() {
    const e = this.entry();
    const d = this.draft();
    if (!e || !d) return;
    const ids = this.data.addEntries(this.date(), [{ foodId: e.foodId, grams: Math.round(d.amount.grams * 10) / 10, unit: d.amount.unit, hour: e.hour, time: d.time, mealId: e.mealId }]);
    this.finish(this.date(), ids);
  }

  /** Recipe in the configurator → its ingredients (on the plate, or in the diary when editing an entry). */
  explodeDraft() {
    const d = this.draft();
    if (!d?.food.recipe) return;
    const e = this.entry();
    if (d.mode === 'entry' && e) {
      this.data.splitRecipe(this.date(), { ...e, grams: d.amount.grams });
      return this.finish(this.date(), []);
    }
    this.explodeRecipe(d.food, d.amount, d.mode === 'plate' ? d.key : undefined);
    this.draft.set(null);
  }

  // ---------- logging ----------

  private entryOf(it: { food?: Food; quick?: QuickItem; amount: Amount }, hour: number, mealId?: string): Omit<LogEntry, 'id'> {
    const m = mealId ? { mealId } : {};
    if (!it.food) return { grams: 0, hour, ...m, quick: it.quick };
    if (it.food.source === 'off') this.data.saveFood(it.food); // keep products you used available offline
    return { foodId: it.food.id, grams: Math.round(it.amount.grams * 10) / 10, hour, ...m, unit: it.amount.unit };
  }

  /** Log the plate (and the open new item, if any) to a day and hour/meal; closes the overlay. */
  logPlate(date = this.date(), hour = this.hour(), mealId = this.activeMealId() ?? undefined) {
    const list: Omit<LogEntry, 'id'>[] = this.plate().map((p) => this.entryOf(p, hour, mealId));
    const d = this.draft();
    if (d?.mode === 'new' && d.amount.grams > 0) list.push(this.entryOf(d, hour, mealId));
    if (!list.length) return;
    this.finish(date, this.data.addEntries(date, list));
  }

  /** Log only a quick-add item (plus the plate) — used by the quick tab. */
  logWith(extra: QuickItem) {
    const mealId = this.activeMealId() ?? undefined;
    const m = mealId ? { mealId } : {};
    const list: Omit<LogEntry, 'id'>[] = [...this.plate().map((p) => this.entryOf(p, this.hour(), mealId)), { grams: 0, hour: this.hour(), ...m, quick: extra }];
    this.finish(this.date(), this.data.addEntries(this.date(), list));
  }

  /** `ids`: the entries that were added (empty when an entry was only edited or removed). */
  finish(date: string, ids: string[]) {
    this.logged = true;
    this.host.logged(date, ids);
    this.host.close();
  }

  /** × : asks once before throwing a filled plate away. */
  requestClose() {
    if (this.editId() || this.logged || !this.plate().length) this.host.close();
    else this.confirmClose.set(true);
  }

  // ---------- history, favourites, navigation ----------

  hideFromHistory(food: Food) {
    this.data.hideFromHistory(food.id);
    this.showToast(this.i18n.t('plate.hidden'), () => {
      this.data.hiddenHistory.update((h) => h.filter((x) => x !== food.id));
      this.data.recentIds.update((r) => [food.id, ...r.filter((x) => x !== food.id)]);
    });
  }

  /** Open a page of another screen; the plate waits in UiService.stage for the next time the overlay opens. */
  go(commands: string[], queryParams?: Record<string, string>) {
    const staged = this.plate()
      .filter((p) => p.food)
      .map((p) => ({ foodId: p.food!.id, grams: p.amount.grams, unit: p.amount.unit }));
    if (staged.length) this.ui.stage.update((s) => [...s, ...staged]);
    this.router.navigate(commands, { queryParams });
  }

  /** Foods handed over by other screens go on the plate. */
  consumeStage() {
    const staged = this.ui.stage();
    if (!staged.length) return;
    for (const s of staged) {
      const f = this.data.food(s.foodId);
      if (f) this.addToPlate(f, { grams: s.grams, unit: s.unit });
    }
    this.ui.stage.set([]);
  }
}
