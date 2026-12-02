import { Directive, computed, inject } from '@angular/core';
import { METRIC_COLOR, nutrientColor, tint } from '../../core/colors';
import { DataService, addDays } from '../../core/data.service';
import { I18n } from '../../core/i18n.service';
import { Goal, GoalType, Macros, Profile, Sex, TargetMode } from '../../core/models';
import { ActivityLevel, PROTEIN_TABLE, RATE_RECOMMENDED } from '../../core/engine';

type MacroKey = keyof Macros;

/** Shared logic of the Plan sub-pages and the profile editor (was the single Goal page). */
@Directive()
export class GoalPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);

  protected readonly goalTypes: GoalType[] = ['lose', 'maintain', 'gain'];
  protected readonly modes: TargetMode[] = ['engine', 'manual'];
  protected readonly sexes: Sex[] = ['male', 'female'];
  protected readonly macroKeys: MacroKey[] = ['kcal', 'protein', 'fat', 'carbs'];
  protected readonly g = this.data.goal;
  /** Identity colours for the marks in the Plan and profile templates. */
  protected readonly C = METRIC_COLOR;
  protected readonly color = nutrientColor;
  protected readonly tint = tint;

  protected readonly weekdays = computed(() =>
    Array.from({ length: 7 }, (_, i) => this.i18n.date(addDays('2024-01-01', i), { weekday: 'short' })),
  );

  /** Absolute rate in % bodyweight per week, shown on the slider. */
  protected readonly rateAbs = computed(() => Math.abs(this.g().ratePct));
  protected readonly rateKg = computed(() => (this.rateAbs() / 100) * this.data.trendKg());
  protected readonly eta = computed(() => {
    const { type, targetKg } = this.g();
    // kg still to go in the direction of the goal (a target on the wrong side of the trend never arrives)
    const left = type === 'gain' ? targetKg - this.data.trendKg() : this.data.trendKg() - targetKg;
    if (type === 'maintain' || left < 0.05 || this.rateKg() < 0.01) return '—';
    return this.i18n.date(addDays(this.data.today, Math.round((left / this.rateKg()) * 7)), {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  });

  protected readonly engine = computed(() => this.data.engineTargets());
  protected readonly proteinPerKg = computed(() => this.data.proteinPerKg() ?? this.data.defaultProteinPerKg());
  /** Recommended protein, g/kg: the optimal band of our protein table for the current goal. */
  protected readonly proteinZone = computed(() => (this.data.goal().type === 'lose' ? PROTEIN_TABLE.cut : PROTEIN_TABLE.gainMaintain).optimal);

  /** Recommended weekly rate for the goal (lose / gain), % of body weight. */
  protected readonly rateZone = computed(() => RATE_RECOMMENDED[this.g().type === 'gain' ? 'gain' : 'lose']);

  /** Position of a value on a slider, for the green recommended zone. */
  protected zone(v: number, min: number, max: number): string {
    return ((v - min) / (max - min)) * 100 + '%';
  }
  /** The user's share, or (default) the share the engine's floors really give: fat kcal / target kcal. */
  protected readonly fatPct = computed(() => {
    const own = this.data.fatPct();
    if (own !== null) return own;
    const e = this.engine();
    return e.kcal > 0 ? Math.min(50, Math.max(5, Math.round(((e.fat * 9) / e.kcal) * 100))) : 25;
  });
  protected readonly activities: ActivityLevel[] = [1.2, 1.4, 1.6];
  protected readonly exercises = [0, 0.1, 0.2, 0.3];
  protected readonly checkInText = computed(() => {
    const n = this.data.checkInStatus().inDays;
    return n === 0 ? this.i18n.t('checkin.today') : this.i18n.t('checkin.inDays', { n });
  });
  protected readonly ciExp = computed(() => this.data.lastCheckIn()?.expenditure ?? Math.round(this.data.startExpenditure()));
  protected readonly energyDelta = computed(() => this.engine().kcal - this.ciExp());
  protected readonly manual = this.data.manualTargets;
  protected readonly perWeekday = computed(() => this.manual().kcal.perWeekday);
  protected readonly manualKcalFromMacros = computed(() => {
    const m = this.manual();
    return Math.round(m.protein.value * 4 + m.carbs.value * 4 + m.fat.value * 9);
  });

  protected setGoal(patch: Partial<Goal>) {
    this.data.goal.update((g) => ({ ...g, ...patch }));
  }

  protected setType(type: GoalType) {
    const sign = type === 'lose' ? -1 : 1;
    const g = this.g();
    const trend = this.data.trendKg();
    const rate = sign * (Math.abs(g.ratePct) || 0.5);
    if (type === g.type) return void this.setGoal({ ratePct: rate });
    // a new direction is a new goal: the target moves to the goal's side of the trend (about 5 %, at least 2 kg), progress restarts from the trend
    const step = Math.max(2, Math.round(trend * 0.05 * 2) / 2);
    const targetKg = Math.round((type === 'maintain' ? trend : trend + sign * step) * 10) / 10;
    this.setGoal({ type, ratePct: rate, targetKg, startKg: Math.round(trend * 10) / 10, startDate: this.data.today });
  }

  protected setRate(abs: number) {
    this.setGoal({ ratePct: (this.g().type === 'lose' ? -1 : 1) * +abs });
  }

  protected stepTarget(d: number) {
    this.setGoal({ targetKg: Math.round((this.g().targetKg + d) * 10) / 10 });
  }

  protected setProfile(patch: Partial<Profile>) {
    this.data.profile.update((p) => ({ ...p, ...patch }));
  }

  protected setManual(key: MacroKey, value: number) {
    this.data.manualTargets.update((m) => ({ ...m, [key]: { ...m[key], value: +value, week: Array(7).fill(+value) } }));
  }

  protected setManualDay(key: MacroKey, day: number, value: number) {
    this.data.manualTargets.update((m) => ({ ...m, [key]: { ...m[key], week: m[key].week.map((v, i) => (i === day ? +value : v)) } }));
  }

  protected togglePerWeekday() {
    const on = !this.perWeekday();
    this.data.manualTargets.update((m) => {
      const out = { ...m };
      for (const k of this.macroKeys) out[k] = { ...m[k], perWeekday: on };
      return out;
    });
  }

  protected copyEngine() {
    const e = this.engine();
    for (const k of this.macroKeys) this.setManual(k, e[k]);
    this.data.targetMode.set('manual');
  }

  protected unit(k: MacroKey): string {
    return k === 'kcal' ? this.i18n.t('unit.kcal') : this.i18n.t('unit.g');
  }
}
