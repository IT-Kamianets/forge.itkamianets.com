import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { nutrientColor, groupColor } from '../../../core/colors';
import { DataService } from '../../../core/data.service';
import { I18n, TPipe } from '../../../core/i18n.service';
import { MICROS } from '../../../core/micros';
import { MicroDef } from '../../../core/models';
import { Bar } from '../../../shared/bar';

interface Row {
  key: string;
  name: string;
  unit: string;
  value: number;
  target: number | null;
  min: number | null;
  max: number | null;
  /** Colour of the nutrient (a fat part wears the fat colour even inside "Other"). */
  color: string;
}

interface Section {
  id: string;
  color: string;
  /** The macro of the section (carbs, fat, protein): shown in the heading, so its name is not repeated as a row. */
  head?: Row;
  rows: Row[];
}


const OTHER = ['alcohol', 'caffeine', 'cholesterol', 'choline', 'water'];

/**
 * Every nutrient we have for an amount of food (or a plate / a day), with target, % and a bar with the optimal band.
 * `values` are absolute amounts per nutrient key; nutrients with no data are left out.
 */
@Component({
  selector: 'app-nutrient-breakdown',
  imports: [TPipe, Bar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (s of sections(); track s.id) {
      <section class="sec">
        <h4>
          <i [style.background]="s.color"></i>
          <span class="st">{{ 'plate.sec.' + s.id | t }}</span>
          @if (s.head; as h) {
            <span class="val num">
              {{ fmt(h.value) }}@if (h.target !== null) {<span class="muted"> / {{ fmt(h.target) }}</span>}
              <span class="muted"> {{ h.unit }}</span>
              @if (h.target !== null) {
                <b class="pct">{{ i18n.num((h.value / h.target) * 100) }}%</b>
              }
            </span>
          }
        </h4>
        @if (s.head; as h) {
          @if (h.target !== null) {
            <app-bar [value]="h.value" [max]="h.target * 1.5" [color]="s.color" [height]="4" [target]="h.target" />
          }
        }
        @for (r of s.rows; track r.key) {
          <div class="nrow">
            <div class="line">
              <span class="nm">
                @if (r.color !== s.color) {<i class="rd" [style.background]="r.color"></i>}{{ r.name }}
              </span>
              <span class="val num">
                {{ fmt(r.value) }}@if (r.target !== null) {<span class="muted"> / {{ fmt(r.target) }}</span>}
                <span class="muted"> {{ r.unit }}</span>
                @if (r.target !== null) {
                  <b class="pct">{{ i18n.num((r.value / r.target) * 100) }}%</b>
                }
              </span>
            </div>
            @if (r.target !== null) {
              <app-bar [value]="r.value" [max]="r.target * 1.5" [color]="r.color" [height]="4" [rangeMin]="r.min" [rangeMax]="r.max" [target]="r.target" />
            }
          </div>
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .sec {
      margin-top: 14px;
    }
    h4 {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0 0 6px;
      font-size: 14px;
      font-weight: 750;
    }
    h4 .st {
      flex: 1;
      min-width: 0;
    }
    h4 .val {
      font-size: 13.5px;
    }
    i {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      flex: none;
    }
    .nrow {
      padding: 6px 0;
      border-bottom: 1px solid var(--line);
    }
    .nrow:last-child {
      border-bottom: 0;
    }
    .line {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 4px;
      font-size: 13.5px;
    }
    .nm {
      min-width: 0;
    }
    .rd {
      display: inline-block;
      width: 6px;
      height: 6px;
      margin: 0 6px 1px 0;
      border-radius: 50%;
      vertical-align: middle;
    }
    .val {
      white-space: nowrap;
      font-weight: 600;
    }
    .pct {
      margin-left: 6px;
      font-weight: 700;
    }
  `,
})
export class NutrientBreakdown {
  protected readonly i18n = inject(I18n);
  private readonly data = inject(DataService);

  readonly values = input.required<Record<string, number | null>>();
  /** Day whose targets the numbers are compared with. */
  readonly date = input.required<string>();

  protected readonly sections = computed<Section[]>(() => {
    const v = this.values();
    const date = this.date();
    const has = (k: string) => v[k] !== null && v[k] !== undefined;
    const micro = (m: MicroDef): Row | null => {
      if (!has(m.key) || v[m.key]! < 0.005) return null; // unknown or none: no empty "0,00" rows
      const t = this.data.microTargets()[m.key];
      const target = t && !t.off ? this.data.targetFor(t, date) : null;
      return {
        key: m.key,
        name: this.i18n.name(m.name),
        unit: this.i18n.unit(m.unit),
        value: v[m.key]!,
        target: target && target > 0 ? target : null,
        min: t?.min ?? m.min,
        max: t?.max ?? m.max,
        color: nutrientColor(m.key),
      };
    };
    const macroTargets = this.data.targets(date);
    const macro = (k: 'kcal' | 'protein' | 'fat' | 'carbs'): Row => ({
      key: k,
      name: this.i18n.t('macro.' + k),
      unit: this.i18n.t(k === 'kcal' ? 'unit.kcal' : 'unit.g'),
      value: v[k] ?? 0,
      target: macroTargets[k] > 0 ? macroTargets[k] : null,
      min: null,
      max: null,
      color: nutrientColor(k),
    });
    const group = (g: MicroDef['group'], skip: string[] = []) =>
      MICROS.filter((m) => m.group === g && !skip.includes(m.key))
        .map(micro)
        .filter((r): r is Row => !!r);
    const byKey = (keys: string[]) =>
      keys
        .map((k) => MICROS.find((m) => m.key === k)!)
        .map(micro)
        .filter((r): r is Row => !!r);

    const net: Row[] = has('fiber') && (v['carbs'] ?? 0) - v['fiber']! >= 0.005
      ? [{ key: 'net', name: this.i18n.t('plate.netCarbs'), unit: this.i18n.t('unit.g'), value: Math.max(0, (v['carbs'] ?? 0) - v['fiber']!), target: null, min: null, max: null, color: nutrientColor('netCarbs') }]
      : [];
    return [
      { id: 'carbs', color: nutrientColor('carbs'), head: macro('carbs'), rows: [...group('carbs'), ...net] },
      { id: 'fats', color: nutrientColor('fat'), head: macro('fat'), rows: group('fats', ['cholesterol']) },
      { id: 'protein', color: nutrientColor('protein'), head: macro('protein'), rows: [] },
      { id: 'amino', color: groupColor('amino'), rows: group('amino') },
      { id: 'other', color: groupColor('other'), rows: byKey(OTHER) },
      { id: 'minerals', color: groupColor('minerals'), rows: group('minerals') },
      { id: 'vitamins', color: groupColor('vitamins'), rows: group('vitamins', ['choline']) },
    ].filter((s) => s.head || s.rows.length);
  });

  protected fmt(n: number): string {
    return this.i18n.num(n, n >= 100 ? 0 : n >= 10 ? 1 : 2);
  }
}
