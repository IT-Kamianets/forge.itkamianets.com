import { VISUAL_BF_KEY } from './body-fat';
import { addDays, defaultMeals, weekday } from './data.service';
import { macroTargets } from './engine';
import type { CheckIn, DayLog, Favorite, Food, Lang, LogEntry, MeasureEntry, Text, Theme, WeighIn } from './models';
import type { SavedState } from './persistence';

interface MealItem {
  foodId: string;
  grams: number;
  unit?: { amount: number; label: Text };
}

const U = (amount: number, en: string, uk: string) => ({ amount, label: { en, uk } });

/** Deterministic PRNG (Mulberry32) so demo data is reproducible and smooth. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Real USDA foods (all verified present in `public/data/usda.json`) grouped by meal. */
const MEAL_TEMPLATES: Record<'breakfast' | 'lunch' | 'snack' | 'dinner', { hour: number; options: MealItem[][] }> = {
  breakfast: {
    hour: 8,
    options: [
      [
        { foodId: 'S171287', grams: 100, unit: U(2, 'medium', 'середнє') },
        { foodId: 'S172688', grams: 64, unit: U(2, 'slice', 'скибка') },
        { foodId: 'F328637', grams: 17, unit: U(1, 'slice', 'скибка') },
      ],
      [
        { foodId: 'S173904', grams: 60 },
        { foodId: 'F746778', grams: 240 },
        { foodId: 'S173944', grams: 118, unit: U(1, 'medium', 'середній') },
      ],
      [
        { foodId: 'F330137', grams: 170, unit: U(1, 'container', 'упаковка') },
        { foodId: 'S173904', grams: 40 },
        { foodId: 'S171688', grams: 182, unit: U(1, 'medium', 'середнє') },
      ],
    ],
  },
  lunch: {
    hour: 13,
    options: [
      [
        { foodId: 'S171477', grams: 155 },
        { foodId: 'S168878', grams: 200 },
        { foodId: 'S170457', grams: 123, unit: U(1, 'medium whole', 'середній') },
        { foodId: 'F2346406', grams: 100 },
        { foodId: 'S171413', grams: 10 },
      ],
      [
        { foodId: 'S167818', grams: 140 },
        { foodId: 'S170686', grams: 215 },
        { foodId: 'F2346406', grams: 120 },
      ],
      [
        { foodId: 'S171477', grams: 165 },
        { foodId: 'S170440', grams: 260 },
        { foodId: 'S171413', grams: 8 },
      ],
    ],
  },
  snack: {
    hour: 16,
    options: [
      [
        { foodId: 'F2346384', grams: 200 },
        { foodId: 'S171688', grams: 182, unit: U(1, 'medium', 'середнє') },
      ],
      [
        { foodId: 'S172458', grams: 30 },
        { foodId: 'S172688', grams: 32, unit: U(1, 'slice', 'скибка') },
        { foodId: 'S173944', grams: 118, unit: U(1, 'medium', 'середній') },
      ],
    ],
  },
  dinner: {
    hour: 19,
    options: [
      [
        { foodId: 'S171477', grams: 175 },
        { foodId: 'S170686', grams: 195 },
        { foodId: 'S170457', grams: 150 },
      ],
      [
        { foodId: 'S171287', grams: 150, unit: U(3, 'medium', 'середнє') },
        { foodId: 'S172688', grams: 64, unit: U(2, 'slice', 'скибка') },
        { foodId: 'F2346406', grams: 145 },
      ],
      [
        { foodId: 'S167818', grams: 145 },
        { foodId: 'S170440', grams: 290 },
        { foodId: 'S171413', grams: 10 },
      ],
    ],
  },
};

const DEMO_NOTES: { daysAgo: number; text: Text }[] = [
  { daysAgo: 0, text: { en: 'Good energy this morning; gym planned after work.', uk: 'Гарне самопочуття зранку, після роботи тренування.' } },
  { daysAgo: 2, text: { en: 'Leg day — slightly hungrier in the evening.', uk: 'День ніг — увечері трохи більше хотілося їсти.' } },
  { daysAgo: 6, text: { en: 'Long walk, ~12k steps.', uk: 'Довга прогулянка, ~12 тис. кроків.' } },
  { daysAgo: 11, text: { en: 'Dinner out with friends, estimated portions.', uk: 'Вечеря з друзями, порції приблизно.' } },
  { daysAgo: 18, text: { en: 'Slept poorly, extra coffee.', uk: 'Погано спав, додаткова кава.' } },
  { daysAgo: 25, text: { en: 'New low on the scale!', uk: 'Новий мінімум на вагах!' } },
  { daysAgo: 34, text: { en: 'Upper body session felt strong.', uk: 'Тренування верху пройшло бадьоро.' } },
  { daysAgo: 46, text: { en: 'Busy travel day.', uk: 'Насичений день у дорозі.' } },
  { daysAgo: 58, text: { en: 'Meal prepped chicken and buckwheat for 3 days.', uk: 'Наготував курку й гречку на 3 дні.' } },
  { daysAgo: 72, text: { en: 'First full month logged consistently.', uk: 'Перший повний місяць стабільного обліку.' } },
  { daysAgo: 85, text: { en: 'Getting into the routine.', uk: 'Втягуюся в режим.' } },
];

const DEMO_DAYS = 90;

/**
 * Generates 3 months (90 days) of realistic demo data ending on `today`:
 * daily USDA meals with notes & occasional skipped days, weigh-ins (gradual cut),
 * bi-weekly measurements (US Navy + visual BF%), weekly check-ins, favourites and 1 custom recipe.
 */
export function buildDemoState(today: string, lang: Lang, theme: Theme): Partial<SavedState> {
  const rand = rng(42);
  const startDate = addDays(today, -DEMO_DAYS);
  const noteByOffset = new Map(DEMO_NOTES.map((n) => [n.daysAgo, n.text[lang]]));

  const logs: Record<string, DayLog> = {};
  const usage: Record<string, number> = {};
  let seq = 0;

  for (let back = DEMO_DAYS; back >= 1; back--) {
    const iso = addDays(today, -back);
    const note = noteByOffset.get(back) ?? '';
    // realistic ~6% occasional unlogged day (never in the last 5 days or on noted days)
    if (back > 5 && !note && rand() < 0.06) continue;

    const entries: LogEntry[] = [];
    for (const mealId of ['breakfast', 'lunch', 'snack', 'dinner'] as const) {
      if (mealId === 'snack' && rand() < 0.35) continue;
      const tmpl = MEAL_TEMPLATES[mealId];
      const pick = tmpl.options[Math.floor(rand() * tmpl.options.length)];
      const minute = Math.floor(rand() * 48);
      const time = `${String(tmpl.hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      for (const it of pick) {
        seq++;
        const grams = it.unit ? it.grams : Math.max(5, Math.round((it.grams * (0.88 + rand() * 0.24)) / 5) * 5);
        entries.push({
          id: `d${seq}`,
          foodId: it.foodId,
          grams,
          hour: tmpl.hour,
          time,
          mealId,
          ...(it.unit ? { unit: it.unit } : {}),
        });
        usage[it.foodId] = (usage[it.foodId] ?? 0) + 1;
      }
    }
    logs[iso] = { entries, note };
  }

  // Today: partial day (breakfast + morning snack) so "today so far" looks natural
  logs[today] = {
    entries: [
      { id: 'dt1', foodId: 'S171287', grams: 100, hour: 8, time: '08:15', mealId: 'breakfast', unit: U(2, 'medium', 'середнє') },
      { id: 'dt2', foodId: 'S172688', grams: 64, hour: 8, time: '08:15', mealId: 'breakfast', unit: U(2, 'slice', 'скибка') },
      { id: 'dt3', foodId: 'S173944', grams: 118, hour: 11, time: '11:20', mealId: 'snack', unit: U(1, 'medium', 'середній') },
    ],
    note: noteByOffset.get(0) ?? '',
  };

  // Weigh-ins: steady ~0.35 kg/week cut from 84.0 kg to ~79.4 kg with realistic daily fluctuation
  const weighIns: WeighIn[] = [];
  const startKg = 84.0;
  const endKg = 79.4;
  for (let back = DEMO_DAYS; back >= 0; back--) {
    const progress = (DEMO_DAYS - back) / DEMO_DAYS;
    const mustKeep = back === DEMO_DAYS || back === 0 || back === 1;
    if (!mustKeep && rand() > 0.82) continue;
    // Box-Muller normal noise (sigma ~0.32 kg)
    const u1 = Math.max(1e-6, rand());
    const u2 = rand();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const trend = startKg + (endKg - startKg) * progress;
    const kg = Math.round((trend + (back === 0 ? -0.1 : z * 0.32)) * 10) / 10;
    const includeBf = back === DEMO_DAYS || back === 0 || back % 5 === 0;
    const bf = includeBf ? Math.round((18.8 - 3.3 * progress + z * 0.25) * 10) / 10 : undefined;
    weighIns.push(bf !== undefined ? { date: addDays(today, -back), kg, bf } : { date: addDays(today, -back), kg });
  }

  // Bi-weekly measurements (US Navy circumferences + visual BF%)
  const measurements: MeasureEntry[] = [];
  for (let back = 84; back >= 0; back -= 14) {
    const progress = (DEMO_DAYS - back) / DEMO_DAYS;
    const waist = Math.round((92.4 - 6.2 * progress) * 10) / 10;
    const hips = Math.round((102.5 - 2.8 * progress) * 10) / 10;
    const chest = Math.round((104.5 - 1.2 * progress) * 10) / 10;
    const visualBf = Math.round((19.0 - 3.5 * progress) * 2) / 2;
    measurements.push({
      date: addDays(today, -back),
      values: {
        neck: 39.5,
        waist,
        hips,
        chest,
        armL: 34.2,
        armR: 34.6,
        thighL: 58.0,
        thighR: 58.3,
        [VISUAL_BF_KEY]: visualBf,
      },
    });
  }

  // Weekly check-ins on Mondays across the 90-day window
  const checkIns: CheckIn[] = [];
  let prevAfter: CheckIn['after'];
  for (let back = DEMO_DAYS; back >= 0; back--) {
    const iso = addDays(today, -back);
    if (back !== DEMO_DAYS && weekday(iso) !== 0) continue;
    const progress = (DEMO_DAYS - back) / DEMO_DAYS;
    const trendKg = Math.round((startKg + (endKg - startKg) * progress) * 100) / 100;
    const expenditure = Math.round(2260 - 140 * progress + Math.sin(progress * Math.PI * 3) * 18);
    const after = macroTargets({ expenditure, weightKg: trendKg, goal: 'lose', ratePct: -0.5 });
    checkIns.push({
      date: iso,
      expenditure,
      trendKg,
      ...(prevAfter ? { before: prevAfter } : {}),
      after,
      seen: true,
    });
    prevAfter = after;
  }

  // 1 custom recipe + 3 favourites
  const oatsRecipe: Food = {
    id: 'demo-recipe-oats',
    name: { en: 'Morning oats bowl', uk: 'Ранкова вівсянка' },
    source: 'recipe',
    emoji: '🥣',
    n: {
      kcal: 126.01,
      protein: 4.96,
      fat: 3.29,
      carbs: 20.25,
      fiber: 2.4,
      sugar: 6.57,
      satFat: 0.99,
      sodium: 41.54,
      potassium: 263.87,
      calcium: 77.37,
      iron: 0.76,
    },
    portions: [{ g: 413, amount: 1, label: { en: 'serving', uk: 'порція' } }],
    recipe: {
      servings: 1,
      cookedGrams: 413,
      ingredients: [
        { foodId: 'S173904', grams: 60 },
        { foodId: 'F746778', grams: 220 },
        { foodId: 'S173944', grams: 118 },
        { foodId: 'S172458', grams: 15 },
      ],
      prepMin: 5,
      cookMin: 5,
    },
    createdAt: startDate,
  };

  const favorites: Favorite[] = [
    { id: 'dfav1', foodId: 'demo-recipe-oats', nickname: lang === 'uk' ? 'Мій сніданок' : 'My breakfast', emoji: '🥣', grams: 413, unit: U(1, 'serving', 'порція') },
    { id: 'dfav2', foodId: 'S171477', nickname: lang === 'uk' ? 'Курка 150 г' : 'Chicken 150 g', grams: 150 },
    { id: 'dfav3', foodId: 'S171287', nickname: lang === 'uk' ? '2 яйця' : '2 eggs', grams: 100, unit: U(2, 'medium', 'середнє') },
  ];

  return {
    v: 1,
    onboarded: true,
    theme,
    dashV: 2,
    bfV: 2,
    bfMethod: 'navy',
    timeline: {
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
    },
    profile: { sex: 'male', age: 27, heightCm: 180, activity: 1.4, exercise: 0.2, startBodyFat: 18.8 },
    goal: { type: 'lose', targetKg: 77, ratePct: -0.5, startKg, startDate },
    targetMode: 'engine',
    proteinPerKg: null,
    fatPct: null,
    checkInDay: 0,
    checkIns,
    logs,
    usage,
    recentIds: ['S171287', 'S172688', 'S173944', 'S171477', 'S170686', 'F330137', 'demo-recipe-oats'],
    userFoods: [oatsRecipe],
    favorites,
    hiddenHistory: [],
    weighIns,
    measurements,
    photos: [],
  };
}
