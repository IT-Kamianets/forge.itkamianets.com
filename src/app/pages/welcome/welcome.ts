import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { VISUAL_BF_KEY, navyBodyFat } from '../../core/body-fat';
import { DataService, addDays } from '../../core/data.service';
import { ActivityLevel, RATE_RECOMMENDED, macroTargets, startingExpenditure } from '../../core/engine';
import { I18n, TPipe } from '../../core/i18n.service';
import { BfMethod, DiaryLayout, GoalType, Macros, Sex, TargetMode } from '../../core/models';
import { Icon } from '../../shared/icon';
import { Silhouette } from '../../shared/silhouette';
import { parseDec } from '../body/body-shared';

type BfTab = 'visual' | 'tape' | 'manual';

const MALE_LEVELS = [8, 12, 15, 20, 25, 30, 35, 40];
const FEMALE_LEVELS = [16, 20, 24, 28, 32, 36, 40, 45];

/** First-run onboarding: Welcome splash + 5 focused steps (Basics, Activity, Body fat, Goal & targets, Plan summary). */
@Component({
  selector: 'app-welcome',
  imports: [TPipe, Icon, Silhouette],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './welcome.html',
  styleUrl: './welcome.scss',
})
export class WelcomePage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  private readonly router = inject(Router);

  protected readonly steps = [1, 2, 3, 4, 5];
  protected readonly sexes: Sex[] = ['male', 'female'];
  protected readonly activities: ActivityLevel[] = [1.2, 1.4, 1.6];
  protected readonly exercises = [
    { v: 0, label: 'profile.training.0' },
    { v: 0.1, label: 'profile.training.1' },
    { v: 0.2, label: 'profile.training.2' },
    { v: 0.3, label: 'profile.training.3' },
  ];
  protected readonly bfTabs: BfTab[] = ['visual', 'tape', 'manual'];
  protected readonly goals: GoalType[] = ['lose', 'maintain', 'gain'];

  // ---------- wizard state ----------
  protected readonly step = signal(0);

  // Step 1: basics
  protected readonly name = signal('');
  protected readonly sex = signal<Sex>('male');
  protected readonly age = signal('');
  protected readonly height = signal('');
  protected readonly weight = signal('');

  // Step 2: activity
  protected readonly activity = signal<ActivityLevel>(1.4);
  protected readonly exercise = signal(0.2);

  // Step 3: body fat (optional)
  protected readonly bfTab = signal<BfTab>('visual');
  protected readonly visualBf = signal(18);
  protected readonly visualPicked = signal(false);
  protected readonly neck = signal('');
  protected readonly waist = signal('');
  protected readonly hips = signal('');
  protected readonly manualBf = signal('');
  protected readonly bfSkipped = signal(true);

  // Step 4: goal & targets
  protected readonly goal = signal<GoalType>('maintain');
  protected readonly target = signal('');
  protected readonly rateAbs = signal(0.5);
  protected readonly checkInDay = signal(0);
  protected readonly targetMode = signal<TargetMode>('engine');
  protected readonly manualKcal = signal('');
  protected readonly manualProtein = signal('');
  protected readonly manualFat = signal('');
  protected readonly manualCarbs = signal('');
  private manualSeeded = false;

  // Step 5: diary layout preference
  protected readonly diaryLayout = signal<DiaryLayout>('timeline');

  // ---------- derived ----------

  protected readonly isDark = computed(() => {
    const t = this.data.theme();
    return t === 'dark' || (t === 'system' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches);
  });

  protected readonly cleanName = computed(() => this.name().trim());
  protected readonly ageNum = computed(() => parseDec(this.age()));
  protected readonly heightNum = computed(() => parseDec(this.height()));
  protected readonly weightNum = computed(() => parseDec(this.weight()));

  protected readonly weekdays = computed(() =>
    Array.from({ length: 7 }, (_, i) => this.i18n.date(addDays('2024-01-01', i), { weekday: 'short' })),
  );

  private readonly aboutOk = computed(() => {
    const a = this.ageNum();
    const h = this.heightNum();
    const w = this.weightNum();
    return a !== null && a >= 10 && a <= 100 && h !== null && h >= 100 && h <= 250 && w !== null && w >= 30 && w <= 300;
  });

  // Body fat helpers
  protected readonly visualLevels = computed(() => (this.sex() === 'female' ? FEMALE_LEVELS : MALE_LEVELS));
  protected readonly visualRange = computed<[number, number]>(() => (this.sex() === 'female' ? [14, 50] : [6, 45]));
  protected readonly closestLevel = computed(() => {
    const v = this.visualBf();
    return this.visualLevels().reduce((best, lv) => (Math.abs(lv - v) < Math.abs(best - v) ? lv : best));
  });

  protected readonly tapeBf = computed(() => {
    const h = this.heightNum();
    const n = parseDec(this.neck());
    const w = parseDec(this.waist());
    const hp = parseDec(this.hips());
    if (!h || !n || !w) return undefined;
    const raw = navyBodyFat(this.sex(), h, n, w, hp ?? undefined);
    if (raw === undefined || !isFinite(raw) || raw < 3 || raw > 70) return undefined;
    return Math.round(raw * 10) / 10;
  });

  protected readonly tapeError = computed(() => {
    const n = parseDec(this.neck());
    const w = parseDec(this.waist());
    return n !== null && w !== null && w <= n;
  });

  private readonly manualBfNum = computed(() => {
    const v = parseDec(this.manualBf());
    return v !== null && v > 3 && v < 70 ? Math.round(v * 10) / 10 : undefined;
  });

  /** Live BF% currently selected on the active tab (regardless of whether the step was skipped). */
  private readonly tabBf = computed(() => {
    switch (this.bfTab()) {
      case 'visual':
        return this.visualPicked() ? this.visualBf() : undefined;
      case 'tape':
        return this.tapeBf();
      case 'manual':
        return this.manualBfNum();
    }
  });

  /** Step 3 button state: nothing entered yet, valid BF% ready, or incomplete/invalid input. */
  protected readonly bfStepState = computed<'empty' | 'valid' | 'invalid'>(() => {
    if (this.tabBf() !== undefined) return 'valid';
    if (this.bfTab() === 'visual') return 'empty';
    if (this.bfTab() === 'manual') return this.manualBf().trim() === '' ? 'empty' : 'invalid';
    const anyTape = this.neck().trim() !== '' || this.waist().trim() !== '' || (this.sex() === 'female' && this.hips().trim() !== '');
    return anyTape ? 'invalid' : 'empty';
  });

  /** Body fat % used for the expenditure calculation and saved on finish (undefined when skipped). */
  protected readonly effectiveBf = computed(() => (this.bfSkipped() ? undefined : this.tabBf()));

  protected readonly bfMethodLabel = computed(() => {
    const tab = this.bfTab();
    return tab === 'visual' ? 'mo.ob.bfVisual' : tab === 'tape' ? 'mo.ob.bfTape' : 'mo.ob.bfManual';
  });

  // Expenditure & targets
  protected readonly estimate = computed(() =>
    this.aboutOk()
      ? Math.round(
          startingExpenditure({
            sex: this.sex(),
            age: this.ageNum()!,
            heightCm: this.heightNum()!,
            weightKg: this.weightNum()!,
            bodyFatPct: this.effectiveBf(),
            activity: this.activity(),
            exercise: this.exercise(),
          }),
        )
      : null,
  );

  protected readonly rateZone = computed(() => RATE_RECOMMENDED[this.goal() === 'gain' ? 'gain' : 'lose']);

  protected readonly rateKg = computed(() => ((this.weightNum() ?? 75) * this.rateAbs()) / 100);

  private readonly signedRate = computed(() => {
    const g = this.goal();
    return g === 'maintain' ? 0 : (g === 'lose' ? -1 : 1) * this.rateAbs();
  });

  protected readonly engineTargets = computed<Macros | null>(() => {
    const exp = this.estimate();
    const w = this.weightNum();
    if (exp === null || w === null) return null;
    return macroTargets({
      expenditure: exp,
      weightKg: w,
      goal: this.goal(),
      ratePct: this.signedRate(),
    });
  });

  private readonly manualMacros = computed<Macros | null>(() => {
    const kcal = parseDec(this.manualKcal());
    const protein = parseDec(this.manualProtein());
    const fat = parseDec(this.manualFat());
    const carbs = parseDec(this.manualCarbs());
    if (kcal === null || kcal <= 0 || protein === null || protein < 0 || fat === null || fat < 0 || carbs === null || carbs < 0) {
      return null;
    }
    return { kcal: Math.round(kcal), protein: Math.round(protein), fat: Math.round(fat), carbs: Math.round(carbs) };
  });

  protected readonly finalTargets = computed<Macros | null>(() =>
    this.targetMode() === 'manual' ? this.manualMacros() : this.engineTargets(),
  );

  private readonly goalWeightOk = computed(() => {
    const g = this.goal();
    if (g === 'maintain') return true;
    const t = parseDec(this.target());
    const w = this.weightNum();
    if (t === null || w === null) return false;
    return g === 'lose' ? t < w && t >= 30 : t > w && t <= 300;
  });

  private readonly step4Ok = computed(() => {
    if (!this.goalWeightOk()) return false;
    return this.targetMode() === 'manual' ? this.manualMacros() !== null : true;
  });

  protected readonly etaText = computed(() => {
    if (this.goal() === 'maintain') return '';
    const w = this.weightNum();
    const t = parseDec(this.target());
    const r = this.rateKg();
    if (w === null || t === null || r <= 0) return '';
    const diff = this.goal() === 'lose' ? w - t : t - w;
    if (diff <= 0) return '';
    const weeks = diff / r;
    const date = addDays(this.data.today, Math.round(weeks * 7));
    return this.i18n.t('mo.ob.etaWeeks', { n: this.i18n.num(Math.ceil(weeks)), date: this.i18n.date(date) });
  });

  protected readonly goalSummary = computed(() => {
    const w = this.weightNum() ?? 0;
    const g = this.goal();
    if (g === 'maintain') return this.i18n.t('mo.ob.sumGoalMaintain', { kg: this.i18n.num(w, 1) });
    const t = parseDec(this.target()) ?? w;
    const base = `${this.i18n.num(w, 1)} → ${this.i18n.num(t, 1)} ${this.i18n.t('unit.kg')}`;
    if (this.targetMode() === 'manual') return base;
    const sign = g === 'lose' ? '−' : '+';
    return `${base} · ${sign}${this.i18n.num(this.rateAbs(), 2)} ${this.i18n.t('unit.pctWeek')}`;
  });

  protected zone(v: number, min: number, max: number): string {
    return `${(((v - min) / (max - min)) * 100).toFixed(1)}%`;
  }

  // ---------- actions ----------

  protected setSex(s: Sex) {
    if (this.sex() === s) return;
    this.sex.set(s);
    if (!this.visualPicked()) this.visualBf.set(s === 'female' ? 24 : 18);
  }

  protected pickVisual(v: number) {
    this.visualBf.set(v);
    this.visualPicked.set(true);
    this.bfSkipped.set(false);
  }

  protected skipBf() {
    this.bfSkipped.set(true);
    this.goToStep4();
  }

  protected confirmBf() {
    if (this.bfStepState() !== 'valid') return;
    this.bfSkipped.set(false);
    this.goToStep4();
  }

  private goToStep4() {
    this.ensureTargetWeight();
    if (this.targetMode() === 'manual' && !this.manualSeeded) this.fillManualFromEngine();
    this.step.set(4);
  }

  protected setGoalType(g: GoalType) {
    const changed = this.goal() !== g;
    this.goal.set(g);
    if (changed) {
      if (g === 'lose') this.rateAbs.set(0.5);
      else if (g === 'gain') this.rateAbs.set(0.2);
      this.ensureTargetWeight(true);
    }
  }

  private ensureTargetWeight(force = false) {
    const g = this.goal();
    const w = this.weightNum();
    if (g === 'maintain' || w === null) return;
    const cur = parseDec(this.target());
    const valid = cur !== null && (g === 'lose' ? cur < w && cur >= 30 : cur > w && cur <= 300);
    if (force || !valid) {
      const delta = Math.max(2, Math.round(w * 0.05 * 2) / 2);
      const next = Math.round((g === 'lose' ? Math.max(30, w - delta) : Math.min(300, w + delta)) * 10) / 10;
      this.target.set(String(next));
    }
  }

  protected stepTarget(d: number) {
    const base = parseDec(this.target()) ?? this.weightNum() ?? 70;
    const next = Math.max(30, Math.min(300, Math.round((base + d) * 10) / 10));
    this.target.set(String(next));
  }

  protected setTargetMode(m: TargetMode) {
    this.targetMode.set(m);
    if (m === 'manual' && !this.manualSeeded) this.fillManualFromEngine();
  }

  protected fillManualFromEngine() {
    const e = this.engineTargets();
    if (!e) return;
    this.manualKcal.set(String(e.kcal));
    this.manualProtein.set(String(e.protein));
    this.manualFat.set(String(e.fat));
    this.manualCarbs.set(String(e.carbs));
    this.manualSeeded = true;
  }

  protected stepValid(): boolean {
    switch (this.step()) {
      case 1:
        return this.aboutOk();
      case 2:
        return true;
      case 3:
        return this.bfStepState() !== 'invalid';
      case 4:
        return this.aboutOk() && this.step4Ok();
      case 5:
        return this.aboutOk() && this.step4Ok();
      default:
        return true;
    }
  }

  protected next() {
    const s = this.step();
    if (!this.stepValid() || s >= 5) return;
    if (s === 3) {
      this.confirmBf();
      return;
    }
    if (s === 2) {
      this.step.set(3);
      return;
    }
    this.step.set(s + 1);
  }

  protected back() {
    if (this.step() > 0) this.step.update((n) => n - 1);
  }

  protected tryDemo() {
    this.data.loadDemoData(this.i18n.lang());
    this.router.navigateByUrl('/overview');
  }

  protected start() {
    if (!this.aboutOk() || !this.step4Ok()) return;
    const g = this.goal();
    const weight = this.weightNum()!;
    const bf = this.effectiveBf();
    const measurements: Record<string, number> = {};
    let bfMethod: BfMethod | undefined;
    let weighInBf: number | undefined;

    if (bf !== undefined) {
      if (this.bfTab() === 'tape') {
        const n = parseDec(this.neck());
        const w = parseDec(this.waist());
        const hp = parseDec(this.hips());
        if (n) measurements['neck'] = Math.round(n * 10) / 10;
        if (w) measurements['waist'] = Math.round(w * 10) / 10;
        if (this.sex() === 'female' && hp) measurements['hips'] = Math.round(hp * 10) / 10;
        bfMethod = 'navy';
      } else if (this.bfTab() === 'manual') {
        weighInBf = bf;
        bfMethod = 'manual';
      } else {
        measurements[VISUAL_BF_KEY] = bf;
      }
    }

    const mode = this.targetMode();
    const manual = mode === 'manual' ? this.manualMacros() ?? undefined : undefined;

    this.data.finishOnboarding(
      {
        name: this.cleanName() || undefined,
        sex: this.sex(),
        age: Math.round(this.ageNum()!),
        heightCm: Math.round(this.heightNum()! * 10) / 10,
        activity: this.activity(),
        exercise: this.exercise(),
        startBodyFat: bf,
      },
      weight,
      {
        type: g,
        targetKg: g === 'maintain' ? weight : parseDec(this.target())!,
        ratePct: mode === 'engine' ? this.signedRate() : 0,
        startKg: weight,
        startDate: this.data.today,
      },
      this.checkInDay(),
      {
        targetMode: mode,
        manualTargets: manual,
        bfMethod,
        weighInBf,
        measurements,
        diaryLayout: this.diaryLayout(),
      },
    );
    this.router.navigateByUrl('/overview');
  }
}
