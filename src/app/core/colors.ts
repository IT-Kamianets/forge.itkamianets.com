import { MICROS } from './micros';
import { MicroDef } from './models';

/** Colour token of each nutrient category; the parts of carbs and fat wear their macro's colour. */
const GROUP_TOKEN: Record<MicroDef['group'], string> = {
  amino: 'amino',
  fats: 'fat',
  carbs: 'carbs',
  vitamins: 'vitamins',
  minerals: 'minerals',
  other: 'other',
};

const MACROS = new Set(['kcal', 'protein', 'fat', 'carbs']);
const KEY_TOKEN = new Map(MICROS.map((m) => [m.key, GROUP_TOKEN[m.group]]));
// pseudo nutrients shown next to the real ones
KEY_TOKEN.set('netCarbs', 'carbs');

/** CSS colour of a nutrient: its own for kcal and the macros, its category's for everything else. */
export function nutrientColor(key: string): string {
  if (MACROS.has(key)) return `var(--${key})`;
  return `var(--${KEY_TOKEN.get(key) ?? 'ink-2'})`;
}

/** CSS colour of a nutrient category. */
export const groupColor = (group: MicroDef['group']): string => `var(--${GROUP_TOKEN[group]})`;

/** Body and energy metrics. Intake is the calorie colour; body fat shares the weight colour. */
export const METRIC_COLOR = {
  intake: 'var(--kcal)',
  expenditure: 'var(--expenditure)',
  weight: 'var(--weight)',
  /** Scale weigh-ins: their own colour, apart from the weight trend line. */
  scale: 'var(--scale)',
  bodyfat: 'var(--bodyfat)',
  measure: 'var(--measure)',
} as const;

/** A translucent fill of any colour above (areas, bands, chips). */
export const tint = (color: string, pct = 14): string => `color-mix(in srgb, ${color} ${pct}%, transparent)`;
