import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { ActivityLevel, macroTargets, runEngine, startingExpenditure } from './engine';
import { FoodsService } from './foods.service';
import { MICROS } from './micros';
import {
  BfMethod,
  CheckIn,
  DashSection,
  DashSectionId,
  DayLog,
  DiaryLayout,
  Favorite,
  Food,
  Goal,
  LogEntry,
  Macros,
  MealSlot,
  MeasureEntry,
  Measurement,
  Photo,
  Pose,
  Profile,
  SectionId,
  SectionPref,
  Target,
  TargetMode,
  Theme,
  TimelineSettings,
  WeighIn,
} from './models';
import { BfPoint, manualSeries, navySeries, visualSeries } from './body-fat';
import { buildDemoState } from './demo-data';
import { SavedState, applySaved, snapshotOf } from './persistence';
import { clearState, loadState, photoStore, saveState, shrinkImage } from './storage';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

export function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 86400000);
}

/** 0 = Monday … 6 = Sunday. */
export function weekday(iso: string): number {
  return (new Date(iso + 'T12:00:00').getDay() + 6) % 7;
}

export const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

/** Fewest days between two target updates. */
export const MIN_CHECKIN_DAYS = 4;

export const ALL_SECTIONS: SectionId[] = ['checkin', 'today', 'week', 'energy', 'weight', 'goal', 'nutrients', 'body', 'measurements', 'photos'];

export type TileId = 'expenditure' | 'weight' | 'body' | 'photos';
const ALL_TILES: TileId[] = ['expenditure', 'weight', 'body', 'photos'];

export const ALL_DASH: DashSectionId[] = ['carousel', 'insights', 'nutrition', 'body'];

/** Current clock time "HH:mm". */
export function nowTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);


export function microDefaults(): Record<string, Target> {
  return Object.fromEntries(
    MICROS.map((m) => [m.key, { perWeekday: false, value: m.target, week: Array(7).fill(m.target), ...(m.noTarget ? { off: true } : {}) }]),
  );
}

/** Built-in meal presets: 4 common meals on by default, plus optional presets the user can switch on. */
export function defaultMeals(): MealSlot[] {
  return [
    { id: 'breakfast', name: { en: 'Breakfast', uk: 'Сніданок' }, hour: 8, enabled: true },
    { id: 'brunch', name: { en: 'Brunch', uk: 'Другий сніданок' }, hour: 11, enabled: false },
    { id: 'lunch', name: { en: 'Lunch', uk: 'Обід' }, hour: 13, enabled: true },
    { id: 'snack', name: { en: 'Snack', uk: 'Перекус' }, hour: 16, enabled: true },
    { id: 'afternoon', name: { en: 'Afternoon snack', uk: 'Підвечірок' }, hour: 16, enabled: false },
    { id: 'preworkout', name: { en: 'Pre-workout', uk: 'Перед тренуванням' }, hour: 17, enabled: false },
    { id: 'dinner', name: { en: 'Dinner', uk: 'Вечеря' }, hour: 19, enabled: true },
    { id: 'postworkout', name: { en: 'Post-workout', uk: 'Після тренування' }, hour: 20, enabled: false },
    { id: 'latenight', name: { en: 'Late night', uk: 'Пізня вечеря' }, hour: 22, enabled: false },
    { id: 'other', name: { en: 'Other', uk: 'Інше' }, hour: 12, enabled: false },
  ];
}

/** Keeps the user's saved meal order, flags and custom meals while adding any new built-in presets. */
export function mergeMeals(saved: readonly MealSlot[] | undefined): MealSlot[] {
  const presets = defaultMeals();
  if (!saved?.length) return presets;
  const presetMap = new Map(presets.map((m) => [m.id, m]));
  const seen = new Set<string>();
  const out: MealSlot[] = [];
  for (const m of saved) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    const base = presetMap.get(m.id);
    out.push(base ? { ...base, enabled: m.enabled } : m);
  }
  for (const p of presets) {
    if (!seen.has(p.id)) out.push(p);
  }
  return out;
}

/** Maps a timeline hour (0–23) to the most fitting enabled meal slot. */
export function mealForHour(hour: number, meals: readonly MealSlot[]): string {
  const active = meals.filter((m) => m.enabled);
  const pool = active.length ? active : meals;
  const preferred = hour < 11 ? 'breakfast' : hour < 15 ? 'lunch' : hour < 17 ? 'snack' : hour < 22 ? 'dinner' : 'other';
  if (pool.some((m) => m.id === preferred)) return preferred;
  let best = pool[0];
  let dist = Infinity;
  for (const m of pool) {
    const d = Math.abs(m.hour - hour);
    if (d < dist) {
      dist = d;
      best = m;
    }
  }
  return best?.id ?? 'other';
}

/** Resolves which meal slot an entry belongs to: its explicit `mealId` if still known, else auto-mapped from its hour. */
export function resolveMealId(entry: LogEntry, meals: readonly MealSlot[]): string {
  if (entry.mealId && meals.some((m) => m.id === entry.mealId)) return entry.mealId;
  return mealForHour(entry.hour, meals);
}

/** All user data. Saved on the device after every change. */
@Injectable({ providedIn: 'root' })
export class DataService {
  readonly foodsDb = inject(FoodsService);
  private readonly todayIso = signal(isoDate(new Date()));
  /** Today's date; follows the clock, since the app can stay open past midnight. */
  get today(): string {
    return this.todayIso();
  }
  /** The current hour (0–23), kept up to date like `today`. */
  readonly nowHour = signal(new Date().getHours());

  // ---------- settings ----------
  readonly onboarded = signal(false);
  readonly theme = signal<Theme>('light');
  /** Overview: cards in the top carousel and tiles below it (order + visibility). */
  readonly heroCards = signal<{ id: 'day' | 'week' | 'balance' | 'goal'; visible: boolean }[]>(
    (['week', 'balance', 'day'] as const).map((id) => ({ id, visible: true })),
  );
  readonly tiles = signal<{ id: TileId; visible: boolean }[]>(ALL_TILES.map((id) => ({ id, visible: true })));
  /** Nutrients shown in the Overview strip. */
  readonly pinnedNutrients = signal<string[]>(['fiber', 'sugar', 'satFat']);
  readonly timeline = signal<TimelineSettings>({
    layout: 'timeline',
    meals: defaultMeals(),
    startHour: 6,
    endHour: 23,
    showEmpty: true,
    emptyV2: true,
    emptyV3: true,
    showItemMacros: true,
    showHourTotals: true,
    compact: false,
  });
  readonly sections = signal<SectionPref[]>(ALL_SECTIONS.map((id) => ({ id, visible: true })));
  /** Overview sections (order + visibility), set in Customise. */
  readonly dashSections = signal<DashSection[]>(ALL_DASH.map((id) => ({ id, visible: true })));

  // ---------- food ----------
  readonly logs = signal<Record<string, DayLog>>({});
  /** How many times each food was logged (search ranking). */
  readonly usage = signal<Record<string, number>>({});
  readonly recentIds = signal<string[]>([]);
  readonly favorites = signal<Favorite[]>([]);
  /** Foods the user swiped away from the search history. */
  readonly hiddenHistory = signal<string[]>([]);

  // ---------- body ----------
  readonly profile = signal<Profile>({ sex: 'male', age: 25, heightCm: 178, activity: 1.4, exercise: 0.2 });
  readonly weighIns = signal<WeighIn[]>([]);
  readonly measureDefs: Measurement[] = [
    { key: 'neck', sided: false },
    { key: 'shoulders', sided: false },
    { key: 'chest', sided: false },
    { key: 'waist', sided: false },
    { key: 'hips', sided: false },
    { key: 'arm', sided: true },
    { key: 'armFlexed', sided: true },
    { key: 'forearm', sided: true },
    { key: 'thigh', sided: true },
    { key: 'calf', sided: true },
    { key: 'bust', sided: false },
    { key: 'wrist', sided: true },
    { key: 'ankle', sided: true },
  ];
  readonly measurements = signal<MeasureEntry[]>([]);
  readonly bfMethod = signal<BfMethod>('navy');
  readonly poses = signal<Pose[]>([
    { id: 'front', name: { en: 'Front', uk: 'Спереду' }, custom: false },
    { id: 'back', name: { en: 'Back', uk: 'Ззаду' }, custom: false },
    { id: 'side', name: { en: 'Side', uk: 'Збоку' }, custom: false },
  ]);
  readonly photos = signal<Photo[]>([]);
  /** Object URLs of photo blobs, loaded from IndexedDB. */
  readonly photoUrls = signal<Record<string, string>>({});

  // ---------- goal & targets ----------
  readonly goal = signal<Goal>({ type: 'maintain', targetKg: 75, ratePct: 0, startKg: 75, startDate: this.today });
  readonly targetMode = signal<TargetMode>('engine');
  /** Engine protein in g/kg; null = default from the protein table. */
  readonly proteinPerKg = signal<number | null>(null);
  /** Engine fat in % of calories; null = default 25%. */
  readonly fatPct = signal<number | null>(null);
  readonly manualTargets = signal<Record<keyof Macros, Target>>({
    kcal: { perWeekday: false, value: 2400, week: Array(7).fill(2400) },
    protein: { perWeekday: false, value: 150, week: Array(7).fill(150) },
    carbs: { perWeekday: false, value: 280, week: Array(7).fill(280) },
    fat: { perWeekday: false, value: 70, week: Array(7).fill(70) },
  });
  readonly microTargets = signal<Record<string, Target>>(microDefaults());
  /** Weekday of the regular target update (0 = Monday). */
  readonly checkInDay = signal(0);
  readonly checkIns = signal<CheckIn[]>([]);

  constructor() {
    this.restore();
    // save a moment after the last change (and right away when the app goes to the background)
    let pending: SavedState | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      clearTimeout(timer);
      if (pending) saveState(pending);
      pending = null;
    };
    effect(() => {
      pending = snapshotOf(this);
      clearTimeout(timer);
      timer = setTimeout(flush, 400);
    });
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
    effect(() => this.autoCheckIn());
    const tick = () => {
      const now = new Date();
      this.todayIso.set(isoDate(now));
      this.nowHour.set(now.getHours());
    };
    setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
  }

  // ---------- persistence ----------

  private restore() {
    const s = loadState<SavedState>();
    if (s) applySaved(this, s);
    this.loadPhotoUrls();
  }

  private async loadPhotoUrls() {
    const urls: Record<string, string> = {};
    for (const p of this.photos()) {
      try {
        const blob = await photoStore.get(p.id);
        if (blob) urls[p.id] = URL.createObjectURL(blob);
      } catch {}
    }
    this.photoUrls.set(urls);
  }

  /** The backup: all saved data plus the progress photos (as data URLs, they live outside the saved state). */
  async exportJson(): Promise<string> {
    const photoData: Record<string, string> = {};
    for (const p of this.photos()) {
      try {
        const blob = await photoStore.get(p.id);
        if (blob) photoData[p.id] = await blobToDataUrl(blob);
      } catch {}
    }
    return JSON.stringify({ ...snapshotOf(this), exportedAt: this.today, photoData }, null, 1);
  }

  /** Reads a backup file without applying it: throws when it is not one; `date` = when it was made. */
  parseBackup(text: string, fallbackDate: string): { date: string; state: SavedState } {
    const s = JSON.parse(text) as SavedState;
    if (s?.v !== 1 || !s.logs) throw new Error('Not a backup of this app');
    return { date: s.exportedAt ?? fallbackDate, state: s };
  }

  /** Replaces all data (and the photos, when the backup carries them) with a parsed backup. */
  async importBackup(s: SavedState) {
    applySaved(this, s);
    if (s.photoData) {
      try {
        await photoStore.clear();
        for (const [id, url] of Object.entries(s.photoData)) await photoStore.put(id, await (await fetch(url)).blob());
      } catch {}
    }
    for (const u of Object.values(this.photoUrls())) URL.revokeObjectURL(u);
    await this.loadPhotoUrls();
  }

  async resetAll() {
    clearState();
    try {
      await photoStore.clear();
    } catch {}
    location.reload();
  }

  // ---------- lookups ----------

  food(id: string | undefined): Food | undefined {
    return id ? this.foodsDb.food(id) : undefined;
  }

  day(date: string): DayLog {
    return this.logs()[date] ?? { entries: [], note: '' };
  }

  entryName(e: LogEntry, lang: 'en' | 'uk'): string {
    if (e.quick) return e.quick.name;
    const f = this.food(e.foodId);
    return f ? this.foodsDb.displayName(f, lang) : '?';
  }

  entryMacros(e: LogEntry): Macros {
    if (e.quick) return { kcal: e.quick.kcal, protein: e.quick.protein, carbs: e.quick.carbs, fat: e.quick.fat };
    const f = this.food(e.foodId);
    if (!f) return ZERO;
    const k = e.grams / 100;
    return { kcal: (f.n['kcal'] ?? 0) * k, protein: (f.n['protein'] ?? 0) * k, carbs: (f.n['carbs'] ?? 0) * k, fat: (f.n['fat'] ?? 0) * k };
  }

  /** Any nutrient of one entry (null when the food does not report it). */
  entryNutrient(e: LogEntry, key: string): number | null {
    if (e.quick) return key in ZERO ? (e.quick as unknown as Record<string, number>)[key] : null;
    const v = this.food(e.foodId)?.n[key];
    return v === null || v === undefined ? null : (v * e.grams) / 100;
  }

  sum(list: Macros[]): Macros {
    return list.reduce(
      (a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein, carbs: a.carbs + m.carbs, fat: a.fat + m.fat }),
      ZERO,
    );
  }

  dayTotals(date: string): Macros {
    return this.sum(this.day(date).entries.map((e) => this.entryMacros(e)));
  }

  dayNutrient(date: string, key: string): number {
    return this.day(date).entries.reduce((s, e) => s + (this.entryNutrient(e, key) ?? 0), 0);
  }

  dayMicros(date: string): Record<string, number> {
    return Object.fromEntries(MICROS.map((m) => [m.key, this.dayNutrient(date, m.key)]));
  }

  isLogged(date: string): boolean {
    return this.day(date).entries.length > 0;
  }

  /**
   * What the expenditure engine sees for a day: null = unknown (nothing logged, or marked incomplete),
   * a hand-typed override from the data manager, 0 for a fasting day, else the logged sum.
   */
  engineIntake(date: string): Macros | null {
    if (!this.isFinished(date)) return null;
    const d = this.logs()[date];
    if (!d || d.incomplete) return null;
    if (d.override) return d.override;
    if (d.fasting && !d.entries.length) return ZERO;
    return d.entries.length ? this.dayTotals(date) : null;
  }

  /** Days before today are finished (no confirmation needed); today is still being eaten. */
  isFinished(date: string): boolean {
    return date < this.today;
  }

  /** The first day with any data (food, weigh-in, measurements, photo); today when there is none. "All time" starts here. */
  readonly firstDataDate = computed(() => {
    let first = this.today;
    for (const [d, l] of Object.entries(this.logs())) {
      if (d < first && (l.entries.length || l.override || l.fasting)) first = d;
    }
    const w = this.weighIns()[0]?.date;
    if (w && w < first) first = w;
    for (const m of this.measurements()) if (m.date < first) first = m.date;
    for (const p of this.photos()) if (p.date < first) first = p.date;
    return first;
  });

  /** Age in whole years (from the birth date when known). */
  age(): number {
    const p = this.profile();
    if (!p.birthDate) return p.age;
    const b = new Date(p.birthDate + 'T12:00:00');
    const t = new Date(this.today + 'T12:00:00');
    let a = t.getFullYear() - b.getFullYear();
    if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a--;
    return a;
  }

  /** Entry clock time; older entries without one show the start of their hour. */
  entryTime(e: LogEntry): string {
    return e.time ?? `${String(e.hour).padStart(2, '0')}:00`;
  }

  isFavorite(foodId: string | undefined): boolean {
    return !!foodId && this.favorites().some((f) => f.foodId === foodId);
  }

  targetFor(t: Target, date: string): number {
    return t.perWeekday ? t.week[weekday(date)] : t.value;
  }

  // ---------- engine ----------

  private readonly startDate = computed(() => {
    const dates = [...Object.keys(this.logs()).filter((d) => this.engineIntake(d)), ...this.weighIns().map((w) => w.date)].sort();
    return dates[0] ?? this.today;
  });

  readonly startExpenditure = computed(() => {
    const p = this.profile();
    const w = this.weighIns()[0]?.kg ?? this.goal().startKg;
    return startingExpenditure({
      sex: p.sex,
      age: this.age(),
      heightCm: p.heightCm,
      weightKg: w,
      bodyFatPct: p.startBodyFat,
      activity: p.activity as ActivityLevel,
      exercise: p.exercise,
    });
  });

  /** Daily engine output from the first data day to today. */
  readonly engine = computed(() => {
    const from = this.startDate();
    const n = daysBetween(from, this.today) + 1;
    const scale = new Map(this.weighIns().map((w) => [w.date, w.kg]));
    const dates: string[] = [];
    const days = [];
    for (let i = 0; i < n; i++) {
      const d = addDays(from, i);
      dates.push(d);
      const t = this.engineIntake(d);
      days.push({ weight: scale.get(d) ?? null, intake: t ? t.kcal : null, carbs: t ? t.carbs : null });
    }
    const r = runEngine(days, Array(n).fill(this.startExpenditure()));
    return { dates, expenditure: r.expenditure, mass: r.mass };
  });

  /** Expenditure per day (the equation estimate before the first weigh-in). */
  readonly expenditure = computed(() => {
    const e = this.engine();
    return e.dates.map((date, i) => ({ date, kcal: Math.round(e.expenditure[i] ?? this.startExpenditure()) }));
  });

  /** Expenditure now: the estimate for yesterday (today is still being eaten), else the latest one. */
  readonly tdee = computed(() => {
    const list = this.expenditure();
    const yesterday = addDays(this.today, -1);
    return (list.find((e) => e.date === yesterday) ?? list.at(-1))?.kcal ?? Math.round(this.startExpenditure());
  });

  /** Trend weight = the filter's tissue-mass state. */
  readonly trend = computed(() => {
    const e = this.engine();
    return e.dates.map((date, i) => ({ date, kg: e.mass[i] })).filter((x): x is { date: string; kg: number } => x.kg !== null);
  });

  readonly trendKg = computed(() => this.trend().at(-1)?.kg ?? this.weighIns().at(-1)?.kg ?? this.goal().startKg);
  readonly lastWeighIn = computed(() => this.weighIns().at(-1));

  /** kg per week from the trend over the last 14 days (or as many as exist, at least 7). */
  readonly weeklyRateKg = computed(() => {
    const tr = this.trend();
    if (tr.length < 8) return 0;
    const back = Math.min(14, tr.length - 1);
    return ((tr[tr.length - 1].kg - tr[tr.length - 1 - back].kg) / back) * 7;
  });

  // ---------- targets & check-ins ----------

  readonly lastCheckIn = computed(() => this.checkIns().at(-1));

  /** Days since the last update and the date of the next regular one. */
  readonly checkInStatus = computed(() => {
    const last = this.lastCheckIn();
    const since = last ? daysBetween(last.date, this.today) : Infinity;
    let next = this.today;
    for (let i = 0; i < 21; i++) {
      const d = addDays(this.today, i);
      if (weekday(d) === this.checkInDay() && (!last || daysBetween(last.date, d) >= MIN_CHECKIN_DAYS)) {
        next = d;
        break;
      }
    }
    // a regular update day went by while the app was closed
    let overdue = false;
    if (last) {
      for (let i = MIN_CHECKIN_DAYS; i < since; i++) {
        if (weekday(addDays(last.date, i)) === this.checkInDay()) overdue = true;
      }
    }
    return { since, next, inDays: daysBetween(this.today, next), canUpdate: since >= MIN_CHECKIN_DAYS, overdue };
  });

  engineTargets(): Macros {
    const ci = this.lastCheckIn();
    return macroTargets({
      expenditure: ci?.expenditure ?? this.startExpenditure(),
      weightKg: ci?.trendKg ?? this.trendKg(),
      goal: this.goal().type,
      ratePct: this.goal().ratePct,
      proteinPerKg: this.proteinPerKg(),
      fatPct: this.fatPct(),
    });
  }

  defaultProteinPerKg(): number {
    return this.goal().type === 'lose' ? 2.2 : 2.0;
  }

  targets(date: string): Macros {
    if (this.targetMode() === 'engine') return this.engineTargets();
    const m = this.manualTargets();
    return {
      kcal: this.targetFor(m.kcal, date),
      protein: this.targetFor(m.protein, date),
      carbs: this.targetFor(m.carbs, date),
      fat: this.targetFor(m.fat, date),
    };
  }

  /** Update targets from the latest expenditure and trend weight. */
  checkInNow() {
    const before = this.engineTargets();
    this.checkIns.update((list) => [
      ...list.filter((c) => c.date !== this.today),
      { date: this.today, expenditure: this.tdee(), trendKg: +this.trendKg().toFixed(2), before, seen: false },
    ]);
    this.checkIns.update((list) => list.map((c, i) => (i === list.length - 1 ? { ...c, after: this.engineTargets() } : c)));
  }

  markCheckInSeen() {
    this.checkIns.update((list) => list.map((c, i) => (i === list.length - 1 ? { ...c, seen: true } : c)));
  }

  /**
   * On the chosen weekday (and at least MIN_CHECKIN_DAYS after the last one) targets update by themselves;
   * when that day was missed (the app was not opened), on the first day it is opened after it.
   */
  private autoCheckIn() {
    // without the food base the logged days would count as empty
    if (!this.onboarded() || !this.foodsDb.loaded()) return;
    const st = this.checkInStatus();
    if ((st.inDays === 0 || st.overdue) && st.canUpdate && this.lastCheckIn()?.date !== this.today) {
      queueMicrotask(() => this.checkInNow());
    }
  }

  // ---------- body fat ----------

  latestMeasure(key: string, side?: 'L' | 'R'): number | undefined {
    const id = side ? `${key}${side}` : key;
    for (let i = this.measurements().length - 1; i >= 0; i--) {
      const v = this.measurements()[i].values[id];
      if (v !== undefined) return v;
    }
    return undefined;
  }

  // ---------- mutations: food log ----------

  private setDay(date: string, fn: (d: DayLog) => DayLog) {
    this.logs.update((l) => ({ ...l, [date]: fn(l[date] ?? { entries: [], note: '' }) }));
  }

  /** Amount of each food in its latest diary entry (the default when it is added again). */
  readonly lastAmounts = computed(() => {
    const out = new Map<string, { grams: number; unit?: LogEntry['unit'] }>();
    const logs = this.logs();
    for (const date of Object.keys(logs).sort()) {
      for (const e of logs[date].entries) if (e.foodId && e.grams > 0) out.set(e.foodId, { grams: e.grams, unit: e.unit });
    }
    return out;
  });

  private bumpUsage(foodId?: string) {
    if (!foodId) return;
    this.usage.update((u) => ({ ...u, [foodId]: (u[foodId] ?? 0) + 1 }));
    this.recentIds.update((r) => [foodId, ...r.filter((x) => x !== foodId)].slice(0, 30));
  }

  /** Adds entries to a day; returns their new ids. */
  addEntries(date: string, entries: Omit<LogEntry, 'id'>[]): string[] {
    const time = nowTime();
    const stamp = (e: Omit<LogEntry, 'id'>) =>
      e.time ?? (Number(time.slice(0, 2)) === e.hour ? time : `${String(e.hour).padStart(2, '0')}:00`);
    const added = entries.map((e) => ({ ...e, id: uid(), time: stamp(e) }));
    this.setDay(date, (d) => ({ ...d, entries: [...d.entries, ...added] }));
    entries.forEach((e) => this.bumpUsage(e.foodId));
    return added.map((e) => e.id);
  }

  updateEntry(date: string, id: string, patch: Partial<LogEntry>) {
    this.setDay(date, (d) => ({ ...d, entries: d.entries.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
  }

  removeEntries(date: string, ids: string[]) {
    const set = new Set(ids);
    this.setDay(date, (d) => ({ ...d, entries: d.entries.filter((e) => !set.has(e.id)) }));
  }

  /** Copy (or move) entries to another day; hour = null keeps each entry's own hour, mealId overrides or clears the meal slot. */
  copyEntries(from: string, ids: string[], to: string, hour: number | null, move: boolean, mealId?: string | null) {
    const set = new Set(ids);
    const picked = this.day(from).entries.filter((e) => set.has(e.id));
    if (move) this.removeEntries(from, ids);
    this.setDay(to, (d) => ({
      ...d,
      entries: [
        ...d.entries,
        ...picked.map((e) => {
          const nextMeal = mealId !== undefined ? (mealId ?? undefined) : hour !== null ? undefined : e.mealId;
          return { ...e, id: uid(), hour: hour ?? e.hour, time: hour === null ? e.time : undefined, mealId: nextMeal };
        }),
      ],
    }));
  }

  /** Copy entries to several days at once (each keeps its hour unless one is given). */
  copyEntriesToDates(from: string, ids: string[], dates: string[], hour: number | null) {
    for (const d of dates) this.copyEntries(from, ids, d, hour, false);
  }

  /** Data manager: fasting / incomplete flags and hand-typed totals for one day. */
  setDayMeta(date: string, patch: Pick<DayLog, 'fasting' | 'incomplete' | 'override'>) {
    this.setDay(date, (d) => ({ ...d, ...patch }));
  }

  /** Replace a logged recipe with its ingredients, scaled to the eaten amount. */
  splitRecipe(date: string, entry: LogEntry) {
    const f = this.food(entry.foodId);
    if (!f?.recipe) return;
    const total = f.recipe.cookedGrams || f.recipe.ingredients.reduce((s, i) => s + i.grams, 0);
    const k = entry.grams / total;
    this.removeEntries(date, [entry.id]);
    this.addEntries(
      date,
      f.recipe.ingredients.map((i) => ({ foodId: i.foodId, grams: Math.round(i.grams * k), hour: entry.hour, mealId: entry.mealId })),
    );
  }

  setNote(date: string, note: string) {
    this.setDay(date, (d) => ({ ...d, note }));
  }

  // ---------- mutations: foods ----------

  /** Adds a plain favourite (100 g, no nickname) or removes every favourite of that food. */
  toggleFavorite(foodId: string) {
    if (this.isFavorite(foodId)) this.favorites.update((f) => f.filter((x) => x.foodId !== foodId));
    else this.addFavorite({ foodId, nickname: '', grams: 100 });
  }

  addFavorite(f: Omit<Favorite, 'id'>) {
    this.favorites.update((list) => [{ ...f, id: uid() }, ...list]);
  }

  removeFavorite(id: string) {
    this.favorites.update((list) => list.filter((x) => x.id !== id));
  }

  /** Swipe-left in search history: hide the food from history (it stays in search results). */
  hideFromHistory(foodId: string) {
    this.hiddenHistory.update((h) => (h.includes(foodId) ? h : [...h, foodId]));
    this.recentIds.update((r) => r.filter((x) => x !== foodId));
  }

  /** Foods logged before, newest first (search "History" group), skipping hidden ones. */
  historyFoods(): Food[] {
    const hidden = new Set(this.hiddenHistory());
    const seen = new Set<string>();
    const out: Food[] = [];
    const dates = Object.keys(this.logs()).sort().reverse();
    for (const d of dates) {
      const entries = [...this.logs()[d].entries].reverse();
      for (const e of entries) {
        if (!e.foodId || hidden.has(e.foodId) || seen.has(e.foodId)) continue;
        seen.add(e.foodId);
        const f = this.food(e.foodId);
        if (f) out.push(f);
      }
    }
    return out;
  }

  removeFood(id: string) {
    this.foodsDb.removeUserFood(id);
    this.favorites.update((f) => f.filter((x) => x.foodId !== id));
  }

  saveFood(food: Food) {
    this.foodsDb.upsertUserFood(food);
  }

  /** Nutrients per 100 g of a recipe from its ingredients. */
  recipeNutrients(ingredients: { foodId: string; grams: number }[], cookedGrams?: number): Record<string, number | null> {
    const total = cookedGrams || ingredients.reduce((s, i) => s + i.grams, 0) || 1;
    const out: Record<string, number | null> = {};
    for (const key of ['kcal', 'protein', 'fat', 'carbs', ...MICROS.map((m) => m.key)]) {
      let sum = 0;
      let known = false;
      for (const i of ingredients) {
        const v = this.food(i.foodId)?.n[key];
        if (v !== null && v !== undefined) {
          sum += (v * i.grams) / 100;
          known = true;
        }
      }
      out[key] = known ? (sum / total) * 100 : null;
    }
    return out;
  }

  // ---------- mutations: body ----------

  weighIn(date: string, kg: number, bf?: number) {
    this.weighIns.update((w) =>
      [...w.filter((x) => x.date !== date), bf === undefined ? { date, kg } : { date, kg, bf }].sort((a, b) => a.date.localeCompare(b.date)),
    );
  }

  removeWeighIn(date: string) {
    this.weighIns.update((w) => w.filter((x) => x.date !== date));
  }

  addMeasurements(values: Record<string, number>) {
    this.setMeasurements(this.today, values);
  }

  /**
   * Save measurements of one day, merged with what that day already has: entered values stay,
   * `values` add or overwrite, `cleared` ids (fields the user emptied) are removed.
   */
  setMeasurements(date: string, values: Record<string, number>, cleared: string[] = []) {
    this.measurements.update((m) => {
      const merged = { ...(m.find((x) => x.date === date)?.values ?? {}), ...values };
      for (const id of cleared) delete merged[id];
      return [...m.filter((x) => x.date !== date), ...(Object.keys(merged).length ? [{ date, values: merged }] : [])].sort((a, b) =>
        a.date.localeCompare(b.date),
      );
    });
  }

  removeMeasurements(date: string) {
    this.measurements.update((m) => m.filter((x) => x.date !== date));
  }

  addPose(name: string) {
    this.poses.update((p) => [...p, { id: uid(), name, custom: true }]);
  }

  async addPhoto(poseId: string, file: Blob, date = this.today) {
    const id = uid();
    const blob = await shrinkImage(file);
    await photoStore.put(id, blob);
    this.photoUrls.update((u) => ({ ...u, [id]: URL.createObjectURL(blob) }));
    this.photos.update((p) => [...p, { id, poseId, date }]);
  }

  async removePhoto(id: string) {
    this.photos.update((p) => p.filter((x) => x.id !== id));
    try {
      await photoStore.delete(id);
    } catch {}
  }

  // ---------- onboarding ----------

  finishOnboarding(
    p: Profile,
    weightKg: number,
    goal: Goal,
    checkInDay: number,
    opts?: {
      targetMode?: TargetMode;
      manualTargets?: Macros;
      bfMethod?: BfMethod;
      weighInBf?: number;
      measurements?: Record<string, number>;
      diaryLayout?: DiaryLayout;
    },
  ) {
    this.profile.set(p);
    this.weighIn(this.today, weightKg, opts?.weighInBf);
    if (opts?.measurements && Object.keys(opts.measurements).length) {
      this.setMeasurements(this.today, opts.measurements);
    }
    if (opts?.bfMethod) this.bfMethod.set(opts.bfMethod);
    if (opts?.diaryLayout) this.timeline.update((t) => ({ ...t, layout: opts.diaryLayout }));
    this.goal.set(goal);
    this.checkInDay.set(checkInDay);
    if (opts?.targetMode) this.targetMode.set(opts.targetMode);
    if (opts?.manualTargets) {
      const m = opts.manualTargets;
      this.manualTargets.set({
        kcal: { perWeekday: false, value: m.kcal, week: Array(7).fill(m.kcal) },
        protein: { perWeekday: false, value: m.protein, week: Array(7).fill(m.protein) },
        carbs: { perWeekday: false, value: m.carbs, week: Array(7).fill(m.carbs) },
        fat: { perWeekday: false, value: m.fat, week: Array(7).fill(m.fat) },
      });
    }
    this.checkIns.set([{ date: this.today, expenditure: Math.round(this.startExpenditure()), trendKg: weightKg, after: this.engineTargets(), seen: true }]);
    this.onboarded.set(true);
  }

  loadDemoData(lang: 'en' | 'uk') {
    applySaved(this, buildDemoState(this.today, lang, this.theme()));
  }

  // ---------- diary ----------

  /** Put back entries that were just removed (undo): same ids, hours and times. */
  restoreEntries(date: string, entries: LogEntry[]) {
    this.setDay(date, (d) => ({ ...d, entries: [...d.entries, ...entries] }));
  }

  // ---------- body fat: main metric (by method) and visual ----------

  /** Main body fat over time by the chosen method: Navy per measurement day, or the weigh-in values. */
  readonly bfSeries = computed<BfPoint[]>(() =>
    this.bfMethod() === 'navy' ? navySeries(this.profile(), this.measurements()) : manualSeries(this.weighIns()),
  );

  /** Visual ("by picture") body fat over time, from the measurement days. */
  readonly bfVisualSeries = computed<BfPoint[]>(() => visualSeries(this.measurements()));

  /** Latest main body fat % by the chosen method, if there is one. */
  readonly bf = computed(() => this.bfSeries().at(-1)?.v);
}
