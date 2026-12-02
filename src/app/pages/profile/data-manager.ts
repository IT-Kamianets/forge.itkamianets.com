import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { nutrientColor } from '../../core/colors';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Macros } from '../../core/models';
import { Icon } from '../../shared/icon';
import { groupByMonth } from '../../shared/month-groups';
import { PageHeader } from '../../shared/page-header';
import { Sheet } from '../../shared/sheet';
import { BODY_STYLES, DateStepper, METRIC_COLOR, fieldNum, parseDec } from '../body/body-shared';

const KEYS = ['kcal', 'protein', 'fat', 'carbs'] as const;
type Key = (typeof KEYS)[number];

/** Editor of one day's data for the expenditure estimate (§24c): override values, fasting, incomplete. */
@Component({
  selector: 'app-day-meta-sheet',
  imports: [Sheet, DateStepper, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-sheet [title]="'mo.dm.sheet' | t" (closed)="closed.emit()">
      <app-date-stepper [(value)]="date" />
      <div class="grid-2">
        @for (k of keys; track k) {
          <label class="field">
            <span class="mkl">{{ (k === 'kcal' ? 'mo.dm.energy' : 'macro.' + k) | t }}, {{ (k === 'kcal' ? 'unit.kcal' : 'unit.g') | t }}</span>
            <input class="input" inputmode="decimal" autocomplete="off" [placeholder]="diary()[k]" [value]="draft()[k]" (input)="setField(k, $any($event.target).value)" />
          </label>
        }
      </div>
      <p class="muted small" style="margin:-4px 0 12px">{{ 'mo.dm.blank' | t }}</p>

      <label class="sw">
        <span>{{ 'mo.dm.fasting' | t }}</span>
        <input class="switch" type="checkbox" [checked]="fasting()" (change)="fasting.set($any($event.target).checked)" />
      </label>
      <label class="sw">
        <span>{{ 'mo.dm.incomplete' | t }}<small class="muted">{{ 'mo.dm.incompleteHint' | t }}</small></span>
        <input class="switch" type="checkbox" [checked]="incomplete()" (change)="incomplete.set($any($event.target).checked)" />
      </label>

      <p class="notice small">{{ 'mo.dm.notice' | t }}</p>
      @if (error()) {
        <p class="err">{{ error() | t }}</p>
      }
      <div class="sheet-btns">
        <button class="btn primary block" (click)="save()">{{ 'common.save' | t }}</button>
        <button class="btn block" [disabled]="!hasMeta()" (click)="reset()">{{ 'mo.dm.reset' | t }}</button>
      </div>
    </app-sheet>
  `,
  styles: [
    BODY_STYLES,
    `
    .sw { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line); }
    .sw span { display: flex; flex-direction: column; gap: 2px; }
    .sw small { font-size: 12.5px; }
    .notice { margin: 14px 0; color: var(--ink-2); background: var(--surface-2); border-radius: var(--radius-s); padding: 10px 12px; }
  `,
  ],
})
export class DayMetaSheet {
  private readonly data = inject(DataService);
  private readonly i18n = inject(I18n);
  readonly initialDate = input<string>(this.data.today);
  readonly closed = output<void>();

  protected readonly keys = KEYS;
  protected readonly color = nutrientColor;
  protected readonly date = signal(this.data.today);
  protected readonly draft = signal<Record<Key, string>>({ kcal: '', protein: '', fat: '', carbs: '' });
  protected readonly fasting = signal(false);
  protected readonly incomplete = signal(false);
  protected readonly error = signal('');

  /** What the diary says for the day (shown as the placeholder: an empty field uses it). */
  protected readonly diary = computed<Record<Key, string>>(() => {
    const t = this.data.dayTotals(this.date());
    return { kcal: this.i18n.num(t.kcal), protein: this.i18n.num(t.protein), fat: this.i18n.num(t.fat), carbs: this.i18n.num(t.carbs) };
  });

  protected readonly hasMeta = computed(() => {
    const d = this.data.logs()[this.date()];
    return !!d && (d.fasting || d.incomplete || !!d.override);
  });

  constructor() {
    effect(() => {
      const d = this.initialDate();
      untracked(() => this.date.set(d));
    });
    effect(() => {
      const day = this.data.logs()[this.date()];
      untracked(() => {
        this.error.set('');
        const o = day?.override;
        const f = (v: number | undefined) => (v === undefined ? '' : fieldNum(v, this.i18n.lang(), 1));
        this.draft.set({ kcal: f(o?.kcal), protein: f(o?.protein), fat: f(o?.fat), carbs: f(o?.carbs) });
        this.fasting.set(!!day?.fasting);
        this.incomplete.set(!!day?.incomplete);
      });
    });
  }

  protected setField(k: Key, v: string) {
    this.draft.update((d) => ({ ...d, [k]: v }));
  }

  protected save() {
    const typed: Partial<Record<Key, number>> = {};
    for (const k of KEYS) {
      const text = this.draft()[k].trim();
      if (!text) continue;
      const n = parseDec(text);
      if (n === null || n < 0) return this.error.set('mo.dm.err');
      typed[k] = n;
    }
    const date = this.date();
    let override: Macros | undefined;
    if (Object.keys(typed).length) {
      // an empty field falls back to the diary; calories left empty are counted from typed macros (4/9/4)
      const diary = this.data.dayTotals(date);
      const protein = typed.protein ?? diary.protein;
      const fat = typed.fat ?? diary.fat;
      const carbs = typed.carbs ?? diary.carbs;
      const fromMacros = typed.protein !== undefined || typed.fat !== undefined || typed.carbs !== undefined;
      const kcal = typed.kcal ?? (fromMacros ? protein * 4 + fat * 9 + carbs * 4 : diary.kcal);
      override = { kcal: Math.round(kcal), protein: Math.round(protein * 10) / 10, fat: Math.round(fat * 10) / 10, carbs: Math.round(carbs * 10) / 10 };
    }
    this.data.setDayMeta(date, { fasting: this.fasting() || undefined, incomplete: this.incomplete() || undefined, override });
    this.closed.emit();
  }

  protected reset() {
    this.data.setDayMeta(this.date(), { fasting: undefined, incomplete: undefined, override: undefined });
    this.closed.emit();
  }
}

/** Nutrition data manager (§24c): days that have entries or manual data, newest first. */
@Component({
  selector: 'app-data-manager',
  imports: [TPipe, PageHeader, Icon, DayMetaSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <app-page-header [title]="'mo.dm.title' | t" [back]="true">
        <button class="icon-btn raised" (click)="sheet.set(data.today)" [attr.aria-label]="'mo.dm.add' | t"><app-icon name="plus" [size]="18" /></button>
      </app-page-header>
      <p class="muted small" style="margin:-6px 2px 14px">{{ 'mo.dm.sub' | t }}</p>

      @for (g of groups(); track g.key) {
        <div class="month">{{ g.label }}</div>
        <div class="card hist">
          @for (r of g.items; track r.date) {
            <button class="hrow" (click)="sheet.set(r.date)">
              <span class="d">{{ i18n.date(r.date, { weekday: 'short', day: 'numeric', month: 'short' }) }}</span>
              <span class="right">
                @if (!data.isFinished(r.date)) {
                  <span class="tag">{{ 'mo.dm.soFar' | t }}</span>
                }
                @if (r.fasting) {
                  <span class="tag">{{ 'mo.dm.fastingShort' | t }}</span>
                }
                @if (r.incomplete) {
                  <span class="tag">{{ 'mo.dm.incompleteShort' | t }}</span>
                }
                <span class="v">
                  @if (r.manual) {
                    <app-icon name="edit" [size]="13" />
                  }
                 {{ i18n.num(r.kcal) }} {{ 'unit.kcal' | t }}
                </span>
              </span>
            </button>
          }
        </div>
      } @empty {
        <div class="empty-note">
          <b>{{ 'mo.dm.empty' | t }}</b>
          <p class="muted small" style="margin:4px 0 0">{{ 'mo.dm.emptyHint' | t }}</p>
        </div>
      }
    </main>

    @if (sheet(); as d) {
      <app-day-meta-sheet [initialDate]="d" (closed)="sheet.set(null)" />
    }
  `,
  styles: [
    BODY_STYLES,
    `
    .right { display: inline-flex; align-items: center; gap: 6px; }
    .right .v { display: inline-flex; align-items: center; gap: 5px; }
    .tag { font-size: 12.5px; font-weight: 600; color: var(--ink-2); border: 1px solid var(--line); border-radius: 999px; padding: 1px 8px; }
  `,
  ],
})
export class DataManagerPage {
  protected readonly C = METRIC_COLOR;
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly sheet = signal<string | null>(null);

  protected readonly groups = computed(() => {
    const logs = this.data.logs();
    const rows = Object.entries(logs)
      .filter(([, d]) => d.entries.length || d.fasting || d.incomplete || d.override)
      .map(([date, d]) => ({
        date,
        manual: !!d.override,
        fasting: !!d.fasting,
        incomplete: !!d.incomplete,
        kcal: d.override ? d.override.kcal : this.data.dayTotals(date).kcal,
      }));
    return groupByMonth(rows, (r) => r.date, this.i18n);
  });
}
