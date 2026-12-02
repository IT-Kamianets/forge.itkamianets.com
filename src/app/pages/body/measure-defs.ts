import { I18n } from '../../core/i18n.service';
import { MeasureEntry, Sex } from '../../core/models';

/** Layout of the full-body measurement form and the metric screens. Keys match DataService.measureDefs (sided keys get an L / R suffix). */
export interface MDef {
  key: string;
  sided: boolean;
}
export interface MSection {
  id: 'upper' | 'arms' | 'legs';
  defs: MDef[];
}

export const M_SECTIONS: MSection[] = [
  {
    id: 'upper',
    defs: ['neck', 'shoulders', 'bust', 'chest', 'waist', 'hips'].map((key) => ({ key, sided: false })),
  },
  { id: 'arms', defs: ['arm', 'armFlexed', 'forearm', 'wrist'].map((key) => ({ key, sided: true })) },
  { id: 'legs', defs: ['thigh', 'calf', 'ankle'].map((key) => ({ key, sided: true })) },
];

/** Sections for this person: no bust for men, unless one was entered. */
export function sectionsOf(sex: Sex, ms: readonly MeasureEntry[]): MSection[] {
  if (sex !== 'male' || ms.some((m) => m.values['bust'] !== undefined)) return M_SECTIONS;
  return M_SECTIONS.map((s) => ({ ...s, defs: s.defs.filter((d) => d.key !== 'bust') }));
}

/** Measurement id(s) of a definition: `waist` or `armL`, `armR`. */
export const idsOf = (d: MDef): string[] => (d.sided ? [d.key + 'L', d.key + 'R'] : [d.key]);

export const sectionIds = (s: MSection): string[] => s.defs.flatMap(idsOf);

export const ALL_IDS: string[] = M_SECTIONS.flatMap(sectionIds);

/** Key of the visual body fat % kept next to the cm values (a percentage, not cm). */
export const BF_KEY = 'bf';

/** "Біцепс · ліва" for armL, "Талія" for waist. */
export function labelOf(i18n: I18n, id: string): string {
  const side = /[LR]$/.test(id) && id !== 'bust' ? id.at(-1) : undefined;
  const base = side ? id.slice(0, -1) : id;
  const name = i18n.t('bd.m.' + base);
  return side ? `${name} · ${i18n.t(side === 'L' ? 'bd.m.left' : 'bd.m.right')}` : name;
}

/** Values with a date for one measurement id, oldest first. */
export function seriesOf(ms: readonly MeasureEntry[], id: string): { date: string; v: number }[] {
  return ms.filter((m) => m.values[id] !== undefined).map((m) => ({ date: m.date, v: m.values[id] }));
}

/** Measurement entry of one exact day. */
export const entryOn = (ms: readonly MeasureEntry[], date: string): MeasureEntry | undefined => ms.find((m) => m.date === date);

/** Number of entered values of a day (cm values and body fat). */
export const countOf = (m: MeasureEntry): number => Object.keys(m.values).length;

/** Ratio table rows: waist to height and waist to hips from a set of values. */
export function ratios(values: Record<string, number> | undefined, heightCm: number): { waistHeight: number | null; waistHips: number | null } {
  const w = values?.['waist'];
  const h = values?.['hips'];
  return {
    waistHeight: w && heightCm ? w / heightCm : null,
    waistHips: w && h ? w / h : null,
  };
}
