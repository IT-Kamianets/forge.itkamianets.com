import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { groupColor } from '../../core/colors';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { MICRO_GROUPS } from '../../core/micros';
import { Icon } from '../../shared/icon';
import { Sheet } from '../../shared/sheet';
import { MACRO_KEYS, NutrientInfo } from '../nutrition/nutrient-info';

const OLD_PINNED = ['fiber', 'sodium', 'potassium', 'vitD'];
const NEW_PINNED = ['fiber', 'sugar', 'satFat'];
const R5_PINNED = ['kcal', 'protein', 'fat', 'carbs', 'fiber', 'sugar', 'satFat'];
const PAGES = ['week', 'balance', 'day'] as const;

/**
 * Brings saved state up to date: the old "goal" card is gone (goal progress lives in Insights),
 * missing carousel pages are added back, and the old default pinned nutrients become the new ones.
 */
export function normaliseOverviewState(data: DataService) {
  const cards = data.heroCards();
  const kept = cards.filter((c) => (PAGES as readonly string[]).includes(c.id));
  const missing = PAGES.filter((id) => !kept.some((c) => c.id === id)).map((id) => ({ id, visible: true }));
  if (kept.length !== cards.length || missing.length) data.heroCards.set([...kept, ...missing]);
  const pinned = data.pinnedNutrients();
  const same = (list: string[]) => pinned.length === list.length && list.every((k) => pinned.includes(k));
  // the macros already sit in the Day card, so the old defaults become the short micro list
  if (same(OLD_PINNED) || same(R5_PINNED)) data.pinnedNutrients.set([...NEW_PINNED]);
}

function swap<T>(list: T[], i: number, dir: number): T[] {
  const n = [...list];
  [n[i], n[i + dir]] = [n[i + dir], n[i]];
  return n;
}

/** Customise Overview: sections (order + visibility), carousel pages, pinned nutrients. */
@Component({
  selector: 'app-overview-customize',
  imports: [TPipe, Icon, Sheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .list {
      padding: 2px 14px;
    }
    .icon-btn.sm {
      width: 44px;
      height: 44px;
      &:disabled {
        opacity: 0.3;
      }
    }
    .h {
      margin: 14px 0 6px;
    }
    .h:first-child {
      margin-top: 0;
    }
    .gh {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 12px 0 6px;
      font-size: 13px;
      font-weight: 650;
      color: var(--ink-2);
    }
    .chip {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      min-height: 36px;
    }
    .chip::after {
      content: '';
      position: absolute;
      inset: -4px -2px;
    }
    .chip .dot {
      width: 8px;
      height: 8px;
    }
  `,
  template: `
    <app-sheet [title]="'overview.customize' | t" (closed)="closed.emit()">
      <div class="label h">{{ 'dash.cSections' | t }}</div>
      <div class="card list">
        @for (c of data.dashSections(); track c.id; let i = $index, last = $last) {
          <div class="list-row">
            <span [class.muted]="!c.visible">{{ 'dash.sec.' + c.id | t }}</span>
            <div class="row" style="gap:6px">
              <button class="icon-btn sm" [disabled]="i === 0" (click)="move(i, -1)" [attr.aria-label]="'common.up' | t"><app-icon name="up" [size]="15" /></button>
              <button class="icon-btn sm" [disabled]="last" (click)="move(i, 1)" [attr.aria-label]="'common.down' | t"><app-icon name="down" [size]="15" /></button>
              <input type="checkbox" class="switch" [checked]="c.visible" (change)="toggle(i)" [attr.aria-label]="'dash.sec.' + c.id | t" />
            </div>
          </div>
        }
      </div>

      <div class="label h">{{ 'dash.cPages' | t }}</div>
      <div class="card list">
        @for (c of data.heroCards(); track c.id; let i = $index, last = $last) {
          <div class="list-row">
            <span [class.muted]="!c.visible">{{ 'hero.' + c.id | t }}</span>
            <div class="row" style="gap:6px">
              <button class="icon-btn sm" [disabled]="i === 0" (click)="movePage(i, -1)" [attr.aria-label]="'common.up' | t"><app-icon name="up" [size]="15" /></button>
              <button class="icon-btn sm" [disabled]="last" (click)="movePage(i, 1)" [attr.aria-label]="'common.down' | t"><app-icon name="down" [size]="15" /></button>
              <input type="checkbox" class="switch" [checked]="c.visible" (change)="togglePage(i)" [attr.aria-label]="'hero.' + c.id | t" />
            </div>
          </div>
        }
      </div>

      <div class="label h">{{ 'dash.cPinned' | t }}</div>
      @for (g of groups; track g.id) {
        <div class="gh">
          {{ g.title | t }}
        </div>
        <div class="chips">
          @for (k of g.keys; track k) {
            <button class="chip" [class.on]="pinned().includes(k)" (click)="togglePin(k)" [attr.aria-pressed]="pinned().includes(k)">
             {{ info.name(k) }}
            </button>
          }
        </div>
      }
    </app-sheet>
  `,
})
export class OverviewCustomize {
  protected readonly data = inject(DataService);
  protected readonly info = inject(NutrientInfo);
  protected readonly i18n = inject(I18n);
  readonly closed = output<void>();

  /** Pickable nutrients by category: the energy and macros first, then every micronutrient group. */
  protected readonly groups = [
    { id: 'macros', title: 'dash.grp.macros', keys: [...MACRO_KEYS] as string[], colors: ['var(--protein)', 'var(--fat)', 'var(--carbs)'] },
    ...MICRO_GROUPS.map((g) => ({
      id: g,
      title: 'micro.group.' + g,
      keys: this.info.all.filter((m) => m.kind === 'micro' && m.def?.group === g).map((m) => m.key),
      colors: [groupColor(g)],
    })),
  ];
  protected readonly pinned = this.data.pinnedNutrients;

  protected move(i: number, dir: number) {
    this.data.dashSections.update((l) => swap(l, i, dir));
  }

  protected toggle(i: number) {
    this.data.dashSections.update((l) => l.map((c, k) => (k === i ? { ...c, visible: !c.visible } : c)));
  }

  protected movePage(i: number, dir: number) {
    this.data.heroCards.update((l) => swap(l, i, dir));
  }

  protected togglePage(i: number) {
    this.data.heroCards.update((l) => l.map((c, k) => (k === i ? { ...c, visible: !c.visible } : c)));
  }

  protected togglePin(key: string) {
    this.data.pinnedNutrients.update((p) => (p.includes(key) ? p.filter((k) => k !== key) : p.length >= 4 ? p : [...p, key]));
  }
}
