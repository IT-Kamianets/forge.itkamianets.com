import { migrateBfMethod } from './body-fat';
import type { DataService, TileId } from './data.service';
import { ALL_DASH, ALL_SECTIONS, mergeMeals, microDefaults, uid } from './data.service';
import { MICROS } from './micros';
import type { BfMethod, CheckIn, DashSection, DayLog, Favorite, Food, Goal, Macros, MeasureEntry, Photo, Pose, Profile, SectionPref, Target, TargetMode, Theme, TimelineSettings, WeighIn } from './models';

/** What is kept in localStorage (and in a backup file). Photos themselves live in IndexedDB. */
export interface SavedState {
  v: 1;
  onboarded: boolean;
  theme: Theme;
  timeline: TimelineSettings;
  sections: SectionPref[];
  userFoods: Food[];
  logs: Record<string, DayLog>;
  usage: Record<string, number>;
  recentIds: string[];
  favorites?: (string | Favorite)[];
  hiddenHistory?: string[];
  dashSections?: DashSection[];
  /** 2 = the body metrics section was switched on once. */
  dashV?: number;
  profile: Profile;
  weighIns: WeighIn[];
  measurements: MeasureEntry[];
  /** Main body fat: 'navy' (formula) or 'manual' (weigh-in values). Older saves may say 'visual'. */
  bfMethod?: BfMethod | 'visual';
  /** 2 = the main and the visual body fat are separate metrics and the method is the user's choice (2026-12-02). */
  bfV?: number;
  /** Not used any more; old saves still carry them. */
  bfVisual?: number;
  bfManual?: number;
  poses: Pose[];
  photos: Photo[];
  goal: Goal;
  targetMode: TargetMode;
  proteinPerKg: number | null;
  fatPct: number | null;
  manualTargets: Record<keyof Macros, Target>;
  microTargets: Record<string, Target>;
  checkInDay: number;
  checkIns: CheckIn[];
  heroCards?: { id: 'day' | 'week' | 'balance' | 'goal'; visible: boolean }[];
  tiles?: { id: TileId; visible: boolean }[];
  pinnedNutrients?: string[];
  /** Backup files only: the day of the export and the progress photos as data URLs by photo id. */
  exportedAt?: string;
  photoData?: Record<string, string>;
}

/** Everything that is saved on the device, as one plain object. */
export function snapshotOf(d: DataService): SavedState {
  return {
    v: 1,
    onboarded: d.onboarded(),
    theme: d.theme(),
    timeline: d.timeline(),
    sections: d.sections(),
    userFoods: d.foodsDb.userFoods(),
    logs: d.logs(),
    usage: d.usage(),
    recentIds: d.recentIds(),
    favorites: d.favorites(),
    hiddenHistory: d.hiddenHistory(),
    dashSections: d.dashSections(),
    dashV: 2,
    profile: d.profile(),
    weighIns: d.weighIns(),
    measurements: d.measurements(),
    bfMethod: d.bfMethod(),
    bfV: 2,
    poses: d.poses(),
    photos: d.photos(),
    goal: d.goal(),
    targetMode: d.targetMode(),
    proteinPerKg: d.proteinPerKg(),
    fatPct: d.fatPct(),
    manualTargets: d.manualTargets(),
    microTargets: d.microTargets(),
    checkInDay: d.checkInDay(),
    checkIns: d.checkIns(),
    heroCards: d.heroCards(),
    tiles: d.tiles(),
    pinnedNutrients: d.pinnedNutrients(),
  };
}

/** Puts a saved or imported state into the app, migrating older versions. */
export function applySaved(d: DataService, s: Partial<SavedState>) {
  if (s.onboarded !== undefined) d.onboarded.set(s.onboarded);
  if (s.theme) d.theme.set(s.theme);
  // empty hours are shown by default (emptyV3 resets older saves once); ensure meal presets exist
  if (s.timeline) {
    const base = s.timeline.emptyV3 ? s.timeline : { ...s.timeline, showEmpty: true, emptyV2: true, emptyV3: true };
    d.timeline.set({ ...d.timeline(), ...base, meals: mergeMeals(base.meals) });
  }
  if (s.sections) {
    // keep sections added in newer versions
    const known = new Set(s.sections.map((x) => x.id));
    d.sections.set([
      ...s.sections.filter((x) => ALL_SECTIONS.includes(x.id)),
      ...ALL_SECTIONS.filter((id) => !known.has(id)).map((id) => ({ id, visible: true })),
    ]);
  }
  if (s.userFoods) d.foodsDb.userFoods.set(s.userFoods);
  if (s.logs) d.logs.set(s.logs);
  if (s.usage) d.usage.set(s.usage);
  if (s.recentIds) d.recentIds.set(s.recentIds);
  if (s.favorites)
    d.favorites.set(
      s.favorites.map((f) => (typeof f === 'string' ? { id: uid(), foodId: f, nickname: '', grams: 100 } : f)),
    );
  if (s.hiddenHistory) d.hiddenHistory.set(s.hiddenHistory);
  // legacy saves may list removed sections: start from the current default
  if (s.dashSections && !s.dashSections.some((x) => !ALL_DASH.includes(x.id))) {
    const known = new Set(s.dashSections.map((x) => x.id));
    d.dashSections.set([
      ...s.dashSections.filter((x) => ALL_DASH.includes(x.id)),
      ...ALL_DASH.filter((id) => !known.has(id)).map((id) => ({ id, visible: true })),
    ]);
  }
  // body metrics section is on by default; switch it on once for older saves
  if ((s.dashV ?? 1) < 2) d.dashSections.update((list) => list.map((x) => (x.id === 'body' ? { ...x, visible: true } : x)));
  if (s.profile) d.profile.set(s.profile);
  if (s.weighIns) d.weighIns.set(s.weighIns);
  if (s.measurements) d.measurements.set(s.measurements);
  d.bfMethod.set(migrateBfMethod(s.bfMethod, s.bfV, d.profile(), d.measurements(), d.weighIns()));
  if (s.poses) d.poses.set(s.poses);
  if (s.photos) d.photos.set(s.photos);
  if (s.goal) d.goal.set(s.goal);
  if (s.targetMode) d.targetMode.set(s.targetMode);
  if (s.proteinPerKg !== undefined) d.proteinPerKg.set(s.proteinPerKg);
  if (s.fatPct !== undefined) d.fatPct.set(s.fatPct);
  if (s.manualTargets) d.manualTargets.set(s.manualTargets);
  if (s.microTargets) {
    const merged = { ...microDefaults(), ...s.microTargets };
    // older saves could store noTarget nutrients (non-essential amino acids) with value 0 and no `off` flag
    for (const m of MICROS) {
      const t = merged[m.key];
      if (m.noTarget && t && !t.off && !t.perWeekday && t.value <= 0) merged[m.key] = { ...t, off: true };
    }
    d.microTargets.set(merged);
  }
  if (s.checkInDay !== undefined) d.checkInDay.set(s.checkInDay);
  if (s.checkIns) d.checkIns.set(s.checkIns);
  if (s.heroCards) d.heroCards.set(s.heroCards);
  if (s.tiles) d.tiles.set(s.tiles);
  if (s.pinnedNutrients) d.pinnedNutrients.set(s.pinnedNutrients);
}
