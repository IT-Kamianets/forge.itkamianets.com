import type { ActivityLevel, GoalKind } from './engine';

export type Lang = 'en' | 'uk';
export type Theme = 'system' | 'light' | 'dark';
export type GoalType = GoalKind;
export type TargetMode = 'engine' | 'manual';
export type Sex = 'male' | 'female';
export type Text = { en: string; uk: string };

export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** Nutrients per 100 g keyed by nutrient key (kcal, protein, carbs, fat, fiber, vitC, …). null = unknown. */
export type Nutrients = Record<string, number | null>;

export interface Portion {
  g: number;
  amount: number;
  label: Text;
}

export interface RecipeInfo {
  servings: number;
  /** Weight of the finished dish; defaults to the sum of ingredients. */
  cookedGrams?: number;
  ingredients: { foodId: string; grams: number }[];
  prepMin?: number;
  cookMin?: number;
  link?: string;
  description?: string;
  steps?: string[];
}

export interface Food {
  id: string;
  name: Text;
  source: 'usda' | 'off' | 'mine' | 'recipe';
  brand?: string;
  barcode?: string;
  category?: Text;
  n: Nutrients;
  portions: Portion[];
  recipe?: RecipeInfo;
  /** Own emoji (user foods); otherwise picked from the name. */
  emoji?: string;
  /** Nutrients are per 100 ml (drinks) instead of per 100 g. */
  liquid?: boolean;
  createdAt?: string;
  /** Food this one was copied from ("To custom"). */
  copiedFrom?: string;
}

/** A favourite: a food with a nickname, emoji and a preset amount. */
export interface Favorite {
  id: string;
  foodId: string;
  nickname: string;
  emoji?: string;
  grams: number;
  unit?: { amount: number; label: Text };
}

export interface QuickItem {
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface LogEntry {
  id: string;
  /** Food eaten (absent for a quick-add entry). */
  foodId?: string;
  grams: number;
  hour: number;
  /** Clock time "HH:mm" (when logged, or set by the user). */
  time?: string;
  /** Meal slot id when logged or moved in Meals mode (e.g. 'breakfast', 'lunch', or a custom id). */
  mealId?: string;
  /** How the amount was entered, for display ("1.5 × serving"). */
  unit?: { amount: number; label: Text };
  quick?: QuickItem;
}

export interface DayLog {
  entries: LogEntry[];
  note: string;
  /** Data manager: a fasting day counts as 0 kcal eaten. */
  fasting?: boolean;
  /** Data manager: an incomplete day is left out of the expenditure engine. */
  incomplete?: boolean;
  /** Data manager: totals typed by hand; they replace the logged sum for the engine (not the diary). */
  override?: Macros;
}

export interface WeighIn {
  date: string;
  kg: number;
  /** Body fat % measured together with the weight (optional). */
  bf?: number;
}

export interface MicroDef {
  key: string;
  group: 'amino' | 'carbs' | 'fats' | 'vitamins' | 'minerals' | 'other';
  unit: string;
  name: Text;
  /** Default daily target and optimal range. */
  target: number;
  min: number;
  max: number;
  /** No recommended amount (non-essential amino acids): the target starts as "None". */
  noTarget?: boolean;
}

/** A target that may differ per weekday (index 0 = Monday). */
export interface Target {
  perWeekday: boolean;
  value: number;
  week: number[];
  /** User's own optimal range (micronutrients only); defaults come from MicroDef. */
  min?: number;
  max?: number;
  /** Goal type "None": the nutrient has no target (displays skip it). */
  off?: boolean;
}

export interface Measurement {
  key: string;
  sided: boolean;
}

export interface MeasureEntry {
  date: string;
  values: Record<string, number>;
}

export interface Pose {
  id: string;
  name: Text | string;
  custom: boolean;
}

export interface Photo {
  id: string;
  poseId: string;
  date: string;
}

export interface Goal {
  type: GoalType;
  targetKg: number;
  /** Signed % of bodyweight per week. */
  ratePct: number;
  startKg: number;
  startDate: string;
}

export interface Profile {
  /** Optional first name for personal greetings. */
  name?: string;
  sex: Sex;
  age: number;
  heightCm: number;
  activity: ActivityLevel;
  /** Exercise add-on 0 / 0.1 / 0.2 / 0.3. */
  exercise: number;
  /** Known body fat % at the start, if any (used for the Cunningham start). */
  startBodyFat?: number;
  /** ISO date; when set, age is computed from it. */
  birthDate?: string;
}

/** One target update by the engine. */
export interface CheckIn {
  date: string;
  expenditure: number;
  trendKg: number;
  /** Targets before the update, for the summary card. */
  before?: Macros;
  /** Targets the update produced (the card shows these, not the live ones: later goal edits are not an update). */
  after?: Macros;
  seen: boolean;
}

/** Where the main body fat comes from: the US Navy formula or the values typed at weigh-ins. */
export type BfMethod = 'navy' | 'manual';

export type DiaryLayout = 'timeline' | 'meals';

export interface MealSlot {
  id: string;
  /** Preset name (`{ en, uk }`) or user-typed custom name (`string`). */
  name: Text | string;
  /** Typical hour (0–23), used when logging into this meal on another day or matching timeline hours. */
  hour: number;
  enabled: boolean;
  custom?: boolean;
}

export interface TimelineSettings {
  /** Food log view: hourly timeline or named meals (Breakfast, Lunch, …). */
  layout?: DiaryLayout;
  /** Ordered list of meal slots (presets + user-created custom meals). */
  meals?: MealSlot[];
  /** Which hours the diary shows: all 24, startHour..endHour, or a hand-picked list. */
  hoursMode?: 'all' | 'range' | 'specific';
  specificHours?: number[];
  startHour: number;
  endHour: number;
  showEmpty: boolean;
  /** Set once the round-6 default (empty hours hidden) has been applied to this save. */
  emptyV2?: boolean;
  /** Set once the default flipped back to showing empty hours (`showEmpty: true`). */
  emptyV3?: boolean;
  showItemMacros: boolean;
  showHourTotals: boolean;
  compact: boolean;
}

export type SectionId =
  | 'checkin'
  | 'today'
  | 'week'
  | 'energy'
  | 'weight'
  | 'goal'
  | 'body'
  | 'measurements'
  | 'photos'
  | 'nutrients';

export interface SectionPref {
  id: SectionId;
  visible: boolean;
}

/** Overview (dashboard) sections, in order. */
export type DashSectionId = 'carousel' | 'insights' | 'nutrition' | 'body';

export interface DashSection {
  id: DashSectionId;
  visible: boolean;
}
