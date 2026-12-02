import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataService } from '../../core/data.service';
import { MeasureEntry } from '../../core/models';
import { I18n, TPipe } from '../../core/i18n.service';
import { Icon } from '../../shared/icon';
import { groupByMonth } from '../../shared/month-groups';
import { PageHeader } from '../../shared/page-header';
import { Sheet } from '../../shared/sheet';
import { Silhouette } from '../../shared/silhouette';
import { Spark } from '../../shared/spark';
import { FAT_ID } from './metric-history';
import { BODY_STYLES, DateStepper, METRIC_COLOR, fieldNum, parseDec, tint } from './body-shared';
import { ALL_IDS, BF_KEY, countOf, entryOn, idsOf, labelOf, ratios, sectionIds, sectionsOf, seriesOf } from './measure-defs';

/** Add / edit all measurements of one day (§19): body fat, upper body, arms, legs. */
@Component({
  selector: 'app-measure-sheet',
  imports: [Sheet, DateStepper, TPipe, Silhouette],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-sheet [title]="'bd.fb.sheet' | t" [tall]="true" (closed)="closed.emit()">
      <app-date-stepper [(value)]="date" />

      <h3 class="grp">{{ 'bd.m.sec.fat' | t }}</h3>
      <div class="bf">
        <button class="fig" type="button" (click)="picking.set(true)" [attr.aria-label]="'body.pick' | t">
          <app-silhouette [bf]="bfNow()" [female]="data.profile().sex === 'female'" />
        </button>
        <div style="flex:1">
          <label class="field" style="margin-bottom:8px">
            <span>{{ 'bd.fb.bf' | t }}</span>
            <input class="input" inputmode="decimal" autocomplete="off" [placeholder]="hint(BF)" [value]="draft()[BF] ?? ''" (input)="set(BF, $any($event.target).value)" />
          </label>
          <button class="btn" type="button" (click)="picking.set(true)">{{ 'body.pick' | t }}</button>
        </div>
      </div>

      @for (s of sections(); track s.id) {
        <h3 class="grp">{{ 'bd.m.sec.' + s.id | t }}</h3>
        @for (d of s.defs; track d.key) {
          @if (d.sided) {
            <div class="field">
              <span>{{ 'bd.m.' + d.key | t }}, {{ 'unit.cm' | t }}</span>
              <div class="grid-2">
                @for (id of ids(d); track id) {
                  <input class="input" inputmode="decimal" autocomplete="off" [attr.aria-label]="label(id)" [placeholder]="(id.endsWith('L') ? 'measure.left' : 'measure.right') | t" [value]="draft()[id] ?? ''" (input)="set(id, $any($event.target).value)" />
                }
              </div>
            </div>
          } @else {
            <label class="field">
              <span>{{ 'bd.m.' + d.key | t }}, {{ 'unit.cm' | t }}</span>
              <input class="input" inputmode="decimal" autocomplete="off" [placeholder]="hint(d.key)" [value]="draft()[d.key] ?? ''" (input)="set(d.key, $any($event.target).value)" />
            </label>
          }
        }
      }

      <p class="muted small" style="margin:4px 0 12px">{{ 'bd.fb.blank' | t }}</p>
      @if (error()) {
        <p class="err">{{ error() | t }}</p>
      }
      <div class="sheet-btns">
        <button class="btn primary block" (click)="save()">{{ 'common.save' | t }}</button>
        @if (existing()) {
          @if (!confirm()) {
            <button class="btn block" (click)="confirm.set(true)">{{ 'bd.fb.deleteDay' | t }}</button>
          } @else {
            <button class="btn block" (click)="remove()">{{ 'bd.confirmDelete' | t }}</button>
          }
        }
      </div>
    </app-sheet>

    @if (picking()) {
      <app-sheet [title]="'body.pick' | t" (closed)="picking.set(false)">
        <p class="muted small" style="margin-top:0">{{ 'body.pickHint' | t }}</p>
        <div class="levels">
          @for (lv of levels(); track lv) {
            <button class="level" type="button" (click)="set(BF, '' + lv); picking.set(false)">
              <app-silhouette [bf]="lv" [female]="data.profile().sex === 'female'" />
              <span>{{ lv }}%</span>
            </button>
          }
        </div>
      </app-sheet>
    }
  `,
  styles: [
    BODY_STYLES,
    `
    .grp { margin: 18px 0 8px; font-size: 14px; font-weight: 700; color: var(--ink-2); display: flex; align-items: center; gap: 8px; }
    .grp:first-of-type { margin-top: 4px; }
    .bf { display: flex; gap: 14px; align-items: center; }
    .fig { width: 64px; height: 100px; border: 0; border-radius: 12px; background: var(--surface-2); color: var(--ink); padding: 6px; flex: none; }
    .levels { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .level { border: 2px solid transparent; background: var(--surface); border-radius: 14px; padding: 8px 6px 6px; color: var(--ink-3); display: flex; flex-direction: column; align-items: center; gap: 4px; }
    .level app-silhouette { width: 100%; height: 96px; }
    .level span { color: var(--ink); font-weight: 650; font-size: 13px; }
  `,
  ],
})
export class MeasureSheet {
  protected readonly data = inject(DataService);
  private readonly i18n = inject(I18n);
  readonly initialDate = input<string>(this.data.today);
  readonly closed = output<void>();

  protected readonly BF = BF_KEY;
  protected readonly C = METRIC_COLOR;
  protected readonly sections = computed(() => sectionsOf(this.data.profile().sex, this.data.measurements()));
  protected readonly date = signal(this.data.today);
  protected readonly draft = signal<Record<string, string>>({});
  protected readonly error = signal('');
  protected readonly confirm = signal(false);
  protected readonly picking = signal(false);
  private loaded = false;

  protected readonly existing = computed(() => !!entryOn(this.data.measurements(), this.date()));
  protected readonly levels = computed(() =>
    this.data.profile().sex === 'female' ? [14, 18, 22, 26, 30, 35, 40, 45] : [6, 9, 12, 15, 18, 22, 27, 32],
  );
  protected readonly bfNow = computed(() => parseDec(this.draft()[BF_KEY]) ?? this.data.bfVisualSeries().at(-1)?.v ?? 15);

  protected ids = idsOf;
  protected label(id: string) {
    return labelOf(this.i18n, id);
  }

  /** Placeholder: the latest known value of that measurement. */
  protected hint(id: string): string {
    const v = id === BF_KEY ? this.latest(BF_KEY) : this.latest(id);
    return v === undefined ? '' : fieldNum(v, this.i18n.lang(), 1);
  }
  private latest(id: string): number | undefined {
    const ms = this.data.measurements();
    for (let i = ms.length - 1; i >= 0; i--) if (ms[i].values[id] !== undefined) return ms[i].values[id];
    return undefined;
  }

  constructor() {
    effect(() => {
      const d = this.initialDate();
      untracked(() => this.date.set(d));
    });
    effect(() => {
      const d = this.date();
      const e = entryOn(this.data.measurements(), d);
      untracked(() => {
        this.confirm.set(false);
        this.error.set('');
        if (e) {
          this.draft.set(Object.fromEntries(Object.entries(e.values).map(([k, v]) => [k, fieldNum(v, this.i18n.lang(), 1)])));
          this.loaded = true;
        } else if (this.loaded) {
          this.draft.set({});
          this.loaded = false;
        }
      });
    });
  }

  protected set(id: string, v: string) {
    this.draft.update((d) => ({ ...d, [id]: v }));
  }

  protected save() {
    const values: Record<string, number> = {};
    for (const id of ALL_IDS) {
      const n = parseDec(this.draft()[id]);
      if (n !== null && n > 0) values[id] = Math.round(n * 10) / 10;
    }
    const bfText = (this.draft()[BF_KEY] ?? '').trim();
    if (bfText) {
      const bf = parseDec(bfText);
      if (bf === null || bf <= 0 || bf >= 100) return this.error.set('bd.sc.errBf');
      values[BF_KEY] = Math.round(bf * 10) / 10;
    }
    const date = this.date();
    // fields of that day the user emptied in the sheet are removed; everything else already saved stays
    const cleared = Object.keys(entryOn(this.data.measurements(), date)?.values ?? {}).filter((id) => values[id] === undefined && (ALL_IDS.includes(id) || id === BF_KEY));
    this.data.setMeasurements(date, values, cleared);
    this.closed.emit();
  }

  protected remove() {
    this.data.removeMeasurements(this.date());
    this.closed.emit();
  }
}

interface Card {
  id: string;
  label: string;
  last: { date: string; v: number };
  spark: number[];
}

/**
 * Body: one page for weight and body fat, every measurement that has data, ratios, photos, compare and the
 * history of measurement days. "+" / ?add=1 add or edit a day.
 */
@Component({
  selector: 'app-full-body',
  imports: [TPipe, PageHeader, Icon, RouterLink, MeasureSheet, Spark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <app-page-header [title]="'bd.fb.title' | t" [back]="true">
        <button class="icon-btn raised" (click)="sheet.set(data.today)" [attr.aria-label]="'bd.fb.add' | t"><app-icon name="plus" [size]="18" /></button>
      </app-page-header>

      <div class="grid-2">
        <a class="tile link" routerLink="/weight/scale">
          <span class="label mkl">{{ 'bd.wt.title' | t }}</span>
          <span class="tv">{{ weight() ? i18n.num(weight()!.kg, 1) : '—' }}<span class="unit">{{ 'unit.kg' | t }}</span></span>
          <app-spark [values]="weightSpark()" [color]="C.scale" [area]="false" />
        </a>
        <a class="tile link" [routerLink]="['/body/metric', FAT]">
          <span class="label mkl">{{ 'body.bf' | t }}</span>
          <span class="tv">{{ data.bf() !== undefined ? i18n.num(data.bf()!, 1) : '—' }}<span class="unit">%</span></span>
          <span class="muted small">{{ (data.bfMethod() === 'manual' ? 'bd.bf.subManual' : 'bd.bf.subNavy') | t }}</span>
        </a>
        <a class="tile link" [routerLink]="['/body/metric', BF]">
          <span class="label mkl">{{ 'bd.bfv.title' | t }}</span>
          <span class="tv">{{ visual() ? i18n.num(visual()!.v, 1) : '—' }}<span class="unit">%</span></span>
          <span class="muted small">{{ 'bd.bfv.sub' | t }}</span>
        </a>
      </div>

      @for (g of groups(); track g.id) {
        <section class="sec">
          <h2 class="sec-title">{{ 'bd.m.sec.' + g.id | t }}</h2>
          <div class="grid-2">
            @for (c of g.cards; track c.id) {
              <a class="tile link" [routerLink]="['/body/metric', c.id]">
                <span class="label mkl">{{ c.label }}</span>
                <span class="tv">{{ i18n.num(c.last.v, 1) }}<span class="unit">{{ 'unit.cm' | t }}</span></span>
                <app-spark [values]="c.spark" [color]="C.measure" [area]="false" />
              </a>
            }
          </div>
        </section>
      }

      @if (ratio().waistHeight !== null || ratio().waistHips !== null) {
        <section class="sec">
          <h2 class="sec-title">{{ 'bd.mt.ratios' | t }}</h2>
          <div class="grid-2">
            @if (ratio().waistHeight !== null) {
              <div class="tile">
                <span class="label mkl">{{ 'bd.mt.waistHeight' | t }}</span>
                <span class="tv">{{ i18n.num(ratio().waistHeight!, 2) }}</span>
              </div>
            }
            @if (ratio().waistHips !== null) {
              <div class="tile">
                <span class="label mkl">{{ 'bd.mt.waistHips' | t }}</span>
                <span class="tv">{{ i18n.num(ratio().waistHips!, 2) }}</span>
              </div>
            }
          </div>
        </section>
      }

      <button class="btn block add-m" (click)="sheet.set(data.today)"><app-icon name="plus" [size]="16" />{{ 'bd.fb.addOne' | t }}</button>

      <div class="card rows" style="margin-top:20px">
        <a class="link-row" routerLink="/photos">
          <span><span class="ic" [style.background]="tint(C.measure)" [style.color]="C.measure"><app-icon name="camera" [size]="17" /></span>{{ 'section.photos' | t }}</span><app-icon name="right" [size]="16" />
        </a>
        @if (dates().length >= 2) {
          <a class="link-row" routerLink="/body/compare">
            <span><span class="ic" [style.background]="tint(C.measure)" [style.color]="C.measure"><app-icon name="sliders" [size]="17" /></span>{{ 'bd.fb.compare' | t }}</span><app-icon name="right" [size]="16" />
          </a>
        }
      </div>

      @if (data.measurements().length) {
        <section class="sec">
          <h2 class="sec-title">{{ 'bd.fb.days' | t }}</h2>
          @for (g of history(); track g.key) {
            <div class="month">{{ g.label }}</div>
            <div class="card hist">
              @for (m of g.items; track m.date) {
                <button class="hrow" (click)="sheet.set(m.date)">
                  <span class="d">{{ i18n.date(m.date, { weekday: 'short', day: 'numeric', month: 'short' }) }}</span>
                  <span class="v sum">{{ summary(m) }}</span>
                </button>
              }
            </div>
          }
        </section>
      } @else {
        <div class="empty-note">
          <b>{{ 'bd.fb.empty' | t }}</b>
          <p class="muted small" style="margin:4px 0 0">{{ 'bd.fb.emptyHint' | t }}</p>
        </div>
      }
    </main>

    @if (sheet(); as d) {
      <app-measure-sheet [initialDate]="d" (closed)="sheet.set(null)" />
    }
  `,
  styles: [
    BODY_STYLES,
    `
    a.tile { color: inherit; text-decoration: none; }
    .sec-title { font-size: 16px; }
    .add-m { margin-top: 18px; display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; }
    .link-row { min-height: 48px; }
    .hrow { min-height: 48px; }
    .sum { font-weight: 500; font-size: 13.5px; color: var(--ink-2); text-align: right; min-width: 0; }
  `,
  ],
})
export class FullBodyPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly C = METRIC_COLOR;
  protected readonly tint = tint;
  /** `?add=1` (the "+" quick action) opens the sheet; `t` is a cache buster. */
  readonly add = input<string>();
  readonly t = input<string>();
  protected readonly sheet = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.t();
      if (this.add()) untracked(() => this.sheet.set(this.data.today));
    });
  }

  protected summary(m: MeasureEntry): string {
    const ids = ALL_IDS.filter((id) => m.values[id] !== undefined);
    const shown = ids.slice(0, 2).map((id) => `${labelOf(this.i18n, id)} ${this.i18n.num(m.values[id], 1)}`);
    const rest = countOf(m) - shown.length;
    return shown.length ? shown.join(' · ') + (rest > 0 ? ` +${rest}` : '') : `${this.i18n.t('bd.bfv.title')} ${this.i18n.num(m.values[BF_KEY] ?? 0, 1)}%`;
  }
  protected readonly dates = computed(() => this.data.measurements().map((m) => m.date));
  protected readonly history = computed(() => groupByMonth(this.data.measurements(), (m) => m.date, this.i18n));

  protected readonly weight = this.data.lastWeighIn;
  protected readonly weightSpark = computed(() => this.data.weighIns().slice(-7).map((w) => w.kg));

  protected readonly FAT = FAT_ID;
  protected readonly BF = BF_KEY;
  /** Latest visual ("by picture") body fat. */
  protected readonly visual = computed(() => this.data.bfVisualSeries().at(-1));

  /** Only measurements that have a value: no empty tiles. */
  protected readonly groups = computed(() => {
    const ms = this.data.measurements();
    this.i18n.lang();
    return sectionsOf(this.data.profile().sex, ms)
      .map((s) => ({
        id: s.id,
        cards: sectionIds(s)
          .map((id) => {
            const series = seriesOf(ms, id);
            const last = series.at(-1);
            return last ? ({ id, label: labelOf(this.i18n, id), last, spark: series.slice(-7).map((p) => p.v) } as Card) : null;
          })
          .filter((c): c is Card => !!c),
      }))
      .filter((g) => g.cards.length);
  });

  /** Latest waist and hips (they may come from different days). */
  protected readonly ratio = computed(() => {
    const ms = this.data.measurements();
    const waist = seriesOf(ms, 'waist').at(-1)?.v ?? 0;
    const hips = seriesOf(ms, 'hips').at(-1)?.v ?? 0;
    return ratios({ ...(waist ? { waist } : {}), ...(hips ? { hips } : {}) }, this.data.profile().heightCm);
  });
}
