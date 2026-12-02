import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { PageHeader } from '../../shared/page-header';
import { BODY_STYLES, METRIC_COLOR, arrow, signed } from './body-shared';
import { BF_KEY, entryOn, sectionsOf, labelOf, ratios, sectionIds } from './measure-defs';

interface Row {
  label: string;
  /** Cell texts */
  a: string;
  b: string;
  /** a − b, null if either is missing */
  diff: number | null;
  digits: number;
}

/** Pseudo ids of the main body fat (by the chosen method) in the day tables; the visual one is `BF_KEY`. */
const FAT_KEY = 'fat';

/** Values of one day for the tables: measurements, the day's scale weight and its main body fat by the chosen method. */
function dayValues(data: DataService, date: string): Record<string, number> {
  const out = { ...(entryOn(data.measurements(), date)?.values ?? {}) };
  const w = data.weighIns().find((x) => x.date === date);
  if (w) out['scale'] = w.kg;
  const fat = data.bfSeries().find((p) => p.date === date);
  if (fat) out[FAT_KEY] = fat.v;
  return out;
}

/** Identity colour of a section: weight and body fat are the raspberry pair, the rest are measurements. */
const SECTION_COLOR: Record<string, string> = { weightfat: METRIC_COLOR.weight, upper: METRIC_COLOR.measure, arms: METRIC_COLOR.measure, legs: METRIC_COLOR.measure, ratios: METRIC_COLOR.measure };

const SECTION_TITLE: Record<string, string> = { weightfat: 'bd.mt.weightFat', upper: 'bd.m.sec.upper', arms: 'bd.m.sec.arms', legs: 'bd.m.sec.legs', ratios: 'bd.mt.ratios' };

/** Rows of the sections for one or two days. */
function sectionsFor(data: DataService, i18n: I18n, a: Record<string, number>, b: Record<string, number> | null) {
  const f = (v: number | undefined, d: number) => (v === undefined ? '—' : i18n.num(v, d));
  const mk = (label: string, id: string, d = 1): Row => ({
    label,
    a: f(a[id], d),
    b: b ? f(b[id], d) : '',
    diff: b && a[id] !== undefined && b[id] !== undefined ? a[id] - b[id] : null,
    digits: d,
  });
  const h = data.profile().heightCm;
  const ra = ratios(a, h);
  const rb = b ? ratios(b, h) : null;
  const rr = (label: string, k: 'waistHeight' | 'waistHips'): Row => ({
    label,
    a: ra[k] === null ? '—' : i18n.num(ra[k]!, 2),
    b: rb ? (rb[k] === null ? '—' : i18n.num(rb[k]!, 2)) : '',
    diff: rb && ra[k] !== null && rb[k] !== null ? ra[k]! - rb[k]! : null,
    digits: 2,
  });
  return [
    { id: 'weightfat', rows: [mk(i18n.t('bd.wt.title'), 'scale'), mk(i18n.t('body.bf') + ', %', FAT_KEY), mk(i18n.t('bd.bfv.title') + ', %', BF_KEY)] },
    ...sectionsOf(data.profile().sex, data.measurements()).map((s) => ({ id: s.id as string, rows: sectionIds(s).map((id) => mk(labelOf(i18n, id), id)) })),
    { id: 'ratios', rows: [rr(i18n.t('bd.mt.waistHeight'), 'waistHeight'), rr(i18n.t('bd.mt.waistHips'), 'waistHips')] },
  ];
}

/** View all metrics of one day (§19c); date chips switch the day. */
@Component({
  selector: 'app-body-all',
  imports: [TPipe, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <app-page-header [title]="'bd.all.title' | t" [back]="true" />
      @if (dates().length) {
        <label class="pick one">
          <span class="muted small">{{ 'bd.all.day' | t }}</span>
          <select [value]="sel()" (change)="sel.set($any($event.target).value)" [attr.aria-label]="'bd.all.day' | t">
            @for (d of dates(); track d) {
              <option [value]="d" [selected]="d === sel()">{{ i18n.date(d, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) }}</option>
            }
          </select>
        </label>
        @for (s of sections(); track s.id) {
          <section class="sec" style="margin-top:18px">
            <h2 class="sec-title">{{ SECTION_TITLE[s.id] | t }}</h2>
            <div class="card hist">
              @for (r of s.rows; track r.label) {
                <div class="hrow">
                  <span class="d">{{ r.label }}</span>
                  <span class="v">{{ r.a }}@if (r.a !== '—' && s.id !== 'ratios' && s.id !== 'weightfat') { <span class="muted small" style="font-weight:500"> {{ 'unit.cm' | t }}</span> }</span>
                </div>
              }
            </div>
          </section>
        }
      } @else {
        <div class="empty-note">
          <b>{{ 'bd.all.empty' | t }}</b>
          <p class="muted small" style="margin:4px 0 0">{{ 'bd.mt.emptyHint' | t }}</p>
        </div>
      }
    </main>
  `,
  styles: [
    BODY_STYLES,
    `

    .pick { display: flex; align-items: center; gap: 8px; background: var(--surface-2); border-radius: var(--radius-s); padding: 0 10px; min-height: 48px; flex: 1; min-width: 0; }
    .pick.one { margin-bottom: 4px; }
    .pick select { flex: 1; min-width: 0; border: 0; background: transparent; color: inherit; font: inherit; font-size: 16px; font-weight: 650; min-height: 44px; }
    .ab { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
  `,
  ],
})
export class BodyAllPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly SECTION_TITLE = SECTION_TITLE;
  protected readonly SECTION_COLOR = SECTION_COLOR;
  readonly date = input<string>();
  protected readonly sel = signal(this.data.today);

  constructor() {
    effect(() => {
      const d = this.date();
      if (d) untracked(() => this.sel.set(d));
    });
    effect(() => {
      const ds = this.dates();
      untracked(() => {
        if (ds.length && !ds.includes(this.sel())) this.sel.set(ds[0]);
      });
    });
  }

  protected readonly dates = computed(() => this.data.measurements().map((m) => m.date).reverse());
  protected readonly sections = computed(() => {
    this.i18n.lang();
    return sectionsFor(this.data, this.i18n, dayValues(this.data, this.sel()), null);
  });
}

/** Compare two days side by side (§19d): one picker each for A and B. */
@Component({
  selector: 'app-body-compare',
  imports: [TPipe, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <app-page-header [title]="'bd.cmp.title' | t" [back]="true" />
      @if (dates().length >= 2) {
        <div class="ab">
          <label class="pick">
            <span class="muted small"><b>A</b></span>
            <select [value]="a()" (change)="a.set($any($event.target).value)" aria-label="A">
              @for (d of dates(); track d) {
                <option [value]="d" [selected]="d === a()">{{ fmt(d) }}</option>
              }
            </select>
          </label>
          <button class="icon-btn" (click)="swap()" [attr.aria-label]="'bd.cmp.swap' | t">⇄</button>
          <label class="pick">
            <span class="muted small"><b>B</b></span>
            <select [value]="b()" (change)="b.set($any($event.target).value)" aria-label="B">
              @for (d of dates(); track d) {
                <option [value]="d" [selected]="d === b()">{{ fmt(d) }}</option>
              }
            </select>
          </label>
        </div>
        @for (s of sections(); track s.id) {
          <section class="sec" style="margin-top:18px">
            <h2 class="sec-title">{{ SECTION_TITLE[s.id] | t }}</h2>
            <div class="card tbl">
              <div class="tr th muted small">
                <span>{{ 'bd.cmp.metric' | t }}</span><span>A</span><span>B</span><span>{{ 'bd.change' | t }}</span>
              </div>
              @for (r of s.rows; track r.label) {
                <div class="tr">
                  <span class="d">{{ r.label }}</span>
                  <span class="num">{{ r.a }}</span>
                  <span class="num">{{ r.b }}</span>
                  <span class="num ch">{{ changeText(r) }}</span>
                </div>
              }
            </div>
          </section>
        }
      } @else {
        <div class="empty-note">
          <b>{{ 'bd.cmp.empty' | t }}</b>
          <p class="muted small" style="margin:4px 0 0">{{ 'bd.cmp.emptyHint' | t }}</p>
        </div>
      }
    </main>
  `,
  styles: [
    BODY_STYLES,
    `

    .pick { display: flex; align-items: center; gap: 8px; background: var(--surface-2); border-radius: var(--radius-s); padding: 0 10px; min-height: 48px; flex: 1; min-width: 0; }
    .pick.one { margin-bottom: 4px; }
    .pick select { flex: 1; min-width: 0; border: 0; background: transparent; color: inherit; font: inherit; font-size: 16px; font-weight: 650; min-height: 44px; }
    .ab { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
    .tbl { padding: 4px 14px; }
    .tr { display: grid; grid-template-columns: 1.5fr 0.8fr 0.8fr 1.1fr; gap: 6px; align-items: baseline; padding: 9px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
    .tr:last-child { border-bottom: 0; }
    .tr > span:not(.d) { text-align: right; }
    .tr.th { padding-top: 6px; }
    .ch { font-weight: 650; }
  `,
  ],
})
export class BodyComparePage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly SECTION_TITLE = SECTION_TITLE;
  protected readonly SECTION_COLOR = SECTION_COLOR;
  protected readonly dates = computed(() => this.data.measurements().map((m) => m.date).reverse());
  protected readonly a = signal<string | null>(null);
  protected readonly b = signal<string | null>(null);

  constructor() {
    effect(() => {
      const d = this.dates();
      untracked(() => {
        if (!this.a() || !d.includes(this.a()!)) this.a.set(d[0] ?? null);
        if (!this.b() || !d.includes(this.b()!)) this.b.set(d[1] ?? null);
      });
    });
  }

  protected fmt(d: string | null) {
    if (!d) return '—';
    const sameYear = d.slice(0, 4) === this.data.today.slice(0, 4);
    return this.i18n.date(d, sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: '2-digit' }).replace(/ р\./g, '');
  }

  protected changeText(r: Row): string {
    if (r.diff === null) return '—';
    const eps = 0.5 * 10 ** -r.digits;
    return Math.abs(r.diff) < eps ? this.i18n.t('bd.cmp.same') : `${signed(this.i18n, r.diff, r.digits)} ${arrow(r.diff, eps)}`;
  }

  protected swap() {
    const x = this.a();
    this.a.set(this.b());
    this.b.set(x);
  }

  protected readonly sections = computed(() => {
    this.i18n.lang();
    const a = this.a();
    const b = this.b();
    if (!a || !b) return [];
    return sectionsFor(this.data, this.i18n, dayValues(this.data, a), dayValues(this.data, b));
  });
}
