/**
 * Adaptive expenditure engine (Kalman filter):
 * sigma_B 5, sigma_w 0.8, phi 0.5, tau 0, beta 0.3, beta_days 14, carbs on,
 * kappa ~ N(0.0035, 0.0015²).
 *
 * Timing: day t holds the morning weigh-in of day t and the intake eaten during day t.
 * E[t] is the expenditure estimate at the end of day t.
 */

export const RHO = 7700;

export interface EngineDay {
  /** Morning scale weight, kg (null = no weigh-in). */
  weight: number | null;
  /** Logged intake for the day, kcal (null = day not logged). */
  intake: number | null;
  /** Logged carbohydrate, g (null when the day is not logged). */
  carbs: number | null;
}

export interface EngineParams {
  sigmaB: number;
  sigmaW: number;
  phi: number;
  tau: number;
  beta: number;
  betaDays: number;
  eps: number;
  carbDays: number;
  kappa0: number;
  sigmaKappa0: number;
  sigmaI: number;
  sigmaObs: number;
  robust: boolean;
}

export const SHIPPED: EngineParams = {
  sigmaB: 5,
  sigmaW: 0.8,
  phi: 0.5,
  tau: 0,
  beta: 0.3,
  betaDays: 14,
  eps: 22,
  carbDays: 3,
  kappa0: 0.0035,
  sigmaKappa0: 0.0015,
  sigmaI: 250,
  sigmaObs: 0.1,
  robust: true,
};

export interface EngineResult {
  /** Expenditure estimate per day (null before the first weigh-in). */
  expenditure: (number | null)[];
  /** Tissue-mass state M (a smoothed "true" weight) per day. */
  mass: (number | null)[];
}

type Vec = number[];
type Mat = number[][];

const eye = (n: number): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
const matVec = (A: Mat, x: Vec): Vec => A.map((r) => r.reduce((s, a, j) => s + a * x[j], 0));
const vecMat = (x: Vec, A: Mat): Vec => A[0].map((_, j) => x.reduce((s, xi, i) => s + xi * A[i][j], 0));
const dot = (a: Vec, b: Vec) => a.reduce((s, ai, i) => s + ai * b[i], 0);
const matMul = (A: Mat, B: Mat): Mat => A.map((r) => B[0].map((_, j) => r.reduce((s, a, k) => s + a * B[k][j], 0)));
const transpose = (A: Mat): Mat => A[0].map((_, j) => A.map((r) => r[j]));
const outer = (a: Vec, b: Vec): Mat => a.map((ai) => b.map((bj) => ai * bj));
const add = (A: Mat, B: Mat): Mat => A.map((r, i) => r.map((a, j) => a + B[i][j]));
const sub = (A: Mat, B: Mat): Mat => A.map((r, i) => r.map((a, j) => a - B[i][j]));
const diag = (d: Vec): Mat => d.map((v, i) => d.map((_, j) => (i === j ? v : 0)));

/** EMA that skips missing values and carries the last level forward. */
function ema(x: (number | null)[], alpha: number): (number | null)[] {
  let cur: number | null = null;
  return x.map((v) => {
    if (v !== null) cur = cur === null ? v : cur + alpha * (v - cur);
    return cur;
  });
}

/**
 * Run the filter. `start` is the starting expenditure guess for each day
 * (the equation estimate); only the value on the first weigh-in day is used.
 */
export function runEngine(days: EngineDay[], start: number[], p: EngineParams = SHIPPED): EngineResult {
  const n = days.length;
  const w = days.map((d) => d.weight);
  const I = days.map((d) => d.intake);
  const expenditure: (number | null)[] = Array(n).fill(null);
  const mass: (number | null)[] = Array(n).fill(null);

  // carbs of an unlogged day are unknown too
  const carb = days.map((d) => (d.intake === null ? null : d.carbs));
  const cema = ema(carb, 1 - Math.exp(-1 / p.carbDays));
  const first = carb.findIndex((c) => c !== null);
  const cref = first >= 0 ? (carb[first] as number) : 0;
  const cPrev = Array(n).fill(0);
  for (let t = 1; t < n; t++) cPrev[t] = cema[t - 1] === null ? 0 : (cema[t - 1] as number) - cref;

  const Ibar = ema(I, 1 - Math.exp(-1 / p.betaDays));
  const qEta = p.sigmaW ** 2 * (1 - p.phi ** 2);
  const a = 1 / RHO;
  const g = p.tau + p.beta;

  const t0 = w.findIndex((v) => v !== null);
  if (t0 < 0) return { expenditure, mass };

  let x: Vec = [w[t0] as number, 0, start[t0], p.kappa0];
  let P: Mat = diag([0.3 ** 2, p.sigmaW ** 2, 400 ** 2, p.sigmaKappa0 ** 2]);

  for (let t = t0; t < n; t++) {
    const H = [1, 1, 0, cPrev[t]];
    const wt = w[t];
    if (wt !== null && t > t0) {
      let S = dot(vecMat(H, P), H) + p.sigmaObs ** 2;
      const nu = wt - dot(H, x);
      if (p.robust && nu ** 2 / S > 9) S = S + (nu ** 2 / S / 9 - 1) * S;
      const K = matVec(P, H).map((k) => k / S);
      x = x.map((xi, i) => xi + K[i] * nu);
      P = sub(P, outer(K, vecMat(H, P)));
      P = P.map((r, i) => r.map((v, j) => (v + P[j][i]) / 2));
    }
    mass[t] = x[0];

    const It = I[t];
    const missing = It === null;
    const Ib = Ibar[t] === null ? x[2] : (Ibar[t] as number);
    expenditure[t] = x[2] + (missing ? 0 : p.tau * (It - x[2])) + p.beta * (Ib - x[2]);

    // transition to the next morning
    const F = eye(4);
    F[1][1] = p.phi;
    let sI: number;
    let next: Vec;
    if (missing) {
      next = matVec(F, x);
      sI = 800 * a;
    } else {
      F[0][2] = -(1 - g) * a;
      F[2][2] = 1 - p.eps * (1 - g) * a;
      const drive = ((1 - p.tau) * It - p.beta * Ib) * a;
      const fx = matVec(F, x);
      next = [fx[0] + drive, fx[1], fx[2] + p.eps * drive, fx[3]];
      sI = p.sigmaI * (1 - p.tau) * a;
    }
    x = next;
    const G = [1, 0, missing ? 0 : p.eps, 0];
    const Q = add(outer(G, G).map((r) => r.map((v) => v * sI ** 2)), diag([0, qEta, p.sigmaB ** 2, 1e-5 ** 2]));
    P = add(matMul(matMul(F, P), transpose(F)), Q);
  }
  return { expenditure, mass };
}

// ---------- starting estimate ----------

export type ActivityLevel = 1.2 | 1.4 | 1.6;

export interface StartProfile {
  sex: 'male' | 'female';
  age: number;
  heightCm: number;
  weightKg: number;
  bodyFatPct?: number;
  activity: ActivityLevel;
  /** Exercise add-on, 0 to 0.3. */
  exercise: number;
}

/**
 * Equation start for maintenance: Cunningham (500 + 22 × fat-free mass) when body fat
 * is known, otherwise Mifflin-St Jeor; times activity level plus exercise add-on.
 */
export function startingExpenditure(s: StartProfile): number {
  const factor = s.activity + s.exercise;
  if (s.bodyFatPct !== undefined && s.bodyFatPct > 0) {
    return (500 + 22 * s.weightKg * (1 - s.bodyFatPct / 100)) * factor;
  }
  const bmr = 10 * s.weightKg + 6.25 * s.heightCm - 5 * s.age + (s.sex === 'male' ? 5 : -161);
  return bmr * factor;
}

// ---------- targets ----------

export type GoalKind = 'lose' | 'maintain' | 'gain';

/** Protein targets (g/kg bodyweight). */
export const PROTEIN_TABLE = {
  gainMaintain: { low: 1.6, optimal: [1.6, 2.4], default: 2.0, max: 2.4 },
  cut: { low: 1.8, optimal: [1.6, 2.4], default: 2.2, max: 2.4 },
};

/** Recommended rate of weight change, % of body weight per week (loss 0.25–1.0, lean gain 0.10–0.25). */
export const RATE_RECOMMENDED = { lose: [0.25, 1.0], gain: [0.1, 0.25] } as const;

export interface MacroTargets {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/**
 * Calories first (expenditure + goal rate), then protein, then fat at its default
 * (25% of energy, kept between the floor and 1.5 g/kg), carbs get the rest.
 * Fat floor = max(0.7 g/kg, 20% of energy, 40 g).
 */
export function macroTargets(opts: {
  expenditure: number;
  weightKg: number;
  goal: GoalKind;
  /** Signed % of bodyweight per week. */
  ratePct: number;
  proteinPerKg?: number | null;
  /** Fat in % of calories set by the user (used as is); null = the default 25 % within the safety limits. */
  fatPct?: number | null;
}): MacroTargets {
  const { expenditure, weightKg, goal } = opts;
  const rateKgWeek = goal === 'maintain' ? 0 : (opts.ratePct / 100) * weightKg;
  const kcal = Math.round((expenditure + (rateKgWeek * RHO) / 7) / 10) * 10;
  const table = goal === 'lose' ? PROTEIN_TABLE.cut : PROTEIN_TABLE.gainMaintain;
  const protein = Math.round(weightKg * (opts.proteinPerKg ?? table.default));
  let fat: number;
  if (opts.fatPct != null) {
    // the user's own share (5–50 %): no floor or ceiling
    fat = Math.round(((opts.fatPct / 100) * kcal) / 9);
  } else {
    const floor = Math.max(0.7 * weightKg, (0.2 * kcal) / 9, 40);
    const wanted = (0.25 * kcal) / 9;
    fat = Math.round(Math.min(Math.max(wanted, floor), Math.max(floor, 1.5 * weightKg)));
  }
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat };
}
