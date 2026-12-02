import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { DataService, daysBetween } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { PageHeader } from '../../shared/page-header';
import { Silhouette } from '../../shared/silhouette';
import { BODY_STYLES, METRIC_COLOR } from './body-shared';
import { BF_KEY, M_SECTIONS, labelOf, sectionIds } from './measure-defs';
import { PhotoViewer } from './photos';

/** Compare progress photos (§20): pose tabs, two dates, side by side or overlaid with a slider. */
@Component({
  selector: 'app-photos-compare',
  imports: [TPipe, PageHeader, Silhouette, PhotoViewer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <app-page-header [title]="'bd.pc.title' | t" [back]="true" />

      <div class="chips" style="margin-bottom:12px">
        @for (p of data.poses(); track p.id) {
          <button class="chip" [class.on]="pose() === p.id" (click)="pose.set(p.id)">{{ i18n.name(p.name) }}</button>
        }
      </div>

      @if (dates().length >= 2) {
        <div class="seg" style="margin-bottom:12px">
          <button [class.on]="layout() === 'side'" (click)="layout.set('side')">{{ 'bd.pc.side' | t }}</button>
          <button [class.on]="layout() === 'overlay'" (click)="layout.set('overlay')">{{ 'bd.pc.overlay' | t }}</button>
        </div>

        <div class="pills">
          <button class="pill" [class.on]="active() === 'A'" (click)="active.set('A')"><b>{{ 'bd.pc.before' | t }}</b> {{ fmt(a()) }}</button>
          <button class="pill" [class.on]="active() === 'B'" (click)="active.set('B')"><b>{{ 'bd.pc.after' | t }}</b> {{ fmt(b()) }}</button>
        </div>
        <div class="chips-scroll">
          @for (d of dates(); track d) {
            <button class="chip" [class.on]="d === a() || d === b()" (click)="assign(d)">{{ i18n.date(d, { day: 'numeric', month: 'short' }) }}</button>
          }
        </div>

        @if (layout() === 'overlay') {
          <div class="over" style="margin-top:14px">
            <div class="frame">
              @if (urlB(); as ub) {
                <img class="layer" [src]="ub" alt="" draggable="false" />
              } @else {
                <app-silhouette class="layer ph" [bf]="15" />
              }
              <div class="clip" [style.clip-path]="'inset(0 ' + (100 - pos()) + '% 0 0)'">
                @if (urlA(); as ua) {
                  <img class="layer" [src]="ua" alt="" draggable="false" />
                } @else {
                  <app-silhouette class="layer ph" [bf]="15" />
                }
              </div>
              <div class="handle" [style.left.%]="pos()"><span>⇆</span></div>
              <span class="tag l">{{ 'bd.pc.before' | t }} · {{ fmt(a()) }}</span>
              <span class="tag r">{{ 'bd.pc.after' | t }} · {{ fmt(b()) }}</span>
              <input class="slider" type="range" min="0" max="100" step="0.5" [value]="pos()" (input)="pos.set(+$any($event.target).value)" [attr.aria-label]="'bd.pc.slider' | t" />
            </div>
          </div>
        } @else {
          <div class="two" style="margin-top:14px">
            @for (s of sides(); track s.key) {
              <div class="side">
                <div class="cap">{{ s.title }} · {{ fmt(s.date) }}</div>
                <div class="frame">
                  @if (s.url) {
                    <button class="img" (click)="view.set({ url: s.url, cap: s.title + ' · ' + fmt(s.date) })"><img [src]="s.url" alt="" /></button>
                  } @else {
                    <app-silhouette class="layer ph" [bf]="15" />
                  }
                </div>
              </div>
            }
          </div>
        }

        <div class="two" style="margin-top:14px;align-items:start">
          @for (s of sides(); track s.key) {
            <div class="card metrics">
              <b class="small">{{ 'bd.pc.metrics' | t }}</b>
              @if (s.rows.length) {
                @for (r of s.rows; track r.label) {
                  <div class="mrow"><span class="muted mkl">{{ r.label }}</span><span class="num">{{ r.value }}</span></div>
                }
                @if (s.measDate !== s.date) {
                  <span class="muted small">{{ 'bd.pc.nearest' | t: { d: fmt(s.measDate) } }}</span>
                }
              } @else {
                <span class="muted small">{{ 'bd.pc.noMetrics' | t }}</span>
              }
            </div>
          }
        </div>
      } @else {
        <div class="empty-note">
          <b>{{ 'bd.pc.empty' | t }}</b>
          <p class="muted small" style="margin:4px 0 0">{{ 'bd.pc.emptyHint' | t }}</p>
        </div>
      }
    </main>

    @if (view(); as v) {
      <app-photo-viewer [url]="v.url" [caption]="v.cap" (closed)="view.set(null)" />
    }
  `,
  styles: [
    BODY_STYLES,
    `
    .pills { display: flex; gap: 8px; margin-bottom: 10px; }
    .pill { flex: 1; border: 2px solid var(--line); background: var(--surface); border-radius: 999px; padding: 7px 10px; font-size: 14px; white-space: nowrap; }
    .pill.on { border-color: var(--ink); }
    .chips-scroll { display: flex; gap: 6px; overflow-x: auto; margin: 0 -16px; padding: 0 16px 4px; scrollbar-width: none; }
    .chips-scroll .chip { flex: none; text-transform: uppercase; font-size: 12.5px; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .side .cap { font-size: 12.5px; font-weight: 650; color: var(--ink-2); margin-bottom: 6px; }
    .frame { position: relative; aspect-ratio: 3 / 4; border-radius: 14px; overflow: hidden; background: var(--surface-2); }
    .over { max-width: 380px; margin-inline: auto; }
    .img { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; padding: 0; background: none; }
    .img img, img.layer { width: 100%; height: 100%; object-fit: cover; display: block; }
    .layer { position: absolute; inset: 0; width: 100%; height: 100%; }
    .layer.ph { color: var(--ink-3); opacity: 0.4; padding: 10% 18% 0; box-sizing: border-box; }
    .clip { position: absolute; inset: 0; }
    .handle { position: absolute; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: #fff; box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.25); pointer-events: none; }
    .handle span { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 34px; height: 34px; border-radius: 50%; background: #fff; color: #111; display: grid; place-items: center; font-size: 16px; box-shadow: 0 1px 6px rgba(0, 0, 0, 0.35); }
    .tag { position: absolute; top: 8px; padding: 2px 8px; border-radius: 999px; background: rgba(0, 0, 0, 0.55); color: #fff; font-size: 11.5px; font-weight: 600; pointer-events: none; }
    .tag.l { left: 8px; }
    .tag.r { right: 8px; }
    .slider { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: ew-resize; touch-action: pan-y; }
    .metrics { padding: 12px; display: flex; flex-direction: column; gap: 4px; }
    .mrow { display: flex; justify-content: space-between; gap: 8px; font-size: 13.5px; }
  `,
  ],
})
export class PhotosComparePage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly pose = signal('front');
  protected readonly layout = signal<'side' | 'overlay'>('side');
  protected readonly a = signal<string | null>(null);
  protected readonly b = signal<string | null>(null);
  protected readonly active = signal<'A' | 'B'>('A');
  protected readonly pos = signal(50);
  protected readonly view = signal<{ url: string; cap: string } | null>(null);

  /** Dates with a photo of the chosen pose, newest first. */
  protected readonly dates = computed(() =>
    [...new Set(this.data.photos().filter((p) => p.poseId === this.pose()).map((p) => p.date))].sort().reverse(),
  );

  constructor() {
    effect(() => {
      const d = this.dates();
      untracked(() => {
        // before = the oldest photo, after = the newest
        if (!this.a() || !d.includes(this.a()!)) this.a.set(d.length > 1 ? d[d.length - 1] : null);
        if (!this.b() || !d.includes(this.b()!)) this.b.set(d[0] ?? null);
      });
    });
  }

  protected fmt(d: string | null) {
    return d ? this.i18n.date(d, { day: 'numeric', month: 'short', year: '2-digit' }) : '—';
  }

  protected assign(d: string) {
    if (this.active() === 'A') {
      this.a.set(d);
      this.active.set('B');
    } else {
      this.b.set(d);
      this.active.set('A');
    }
  }

  private urlOn(date: string | null): string | undefined {
    if (!date) return undefined;
    const p = this.data.photos().filter((x) => x.poseId === this.pose() && x.date === date).at(-1);
    return p ? this.data.photoUrls()[p.id] : undefined;
  }
  protected readonly urlA = computed(() => this.urlOn(this.a()));
  protected readonly urlB = computed(() => this.urlOn(this.b()));

  /** Measurements of the photo day, or the nearest measurement day within a week. */
  private measureFor(date: string | null) {
    this.i18n.lang();
    if (!date) return { measDate: '', rows: [] as { label: string; value: string; color: string }[] };
    let best: { date: string; values: Record<string, number> } | null = null;
    for (const m of this.data.measurements()) {
      const gap = Math.abs(daysBetween(date, m.date));
      if (gap <= 7 && (!best || gap < Math.abs(daysBetween(date, best.date)))) best = m;
    }
    // the main body fat (by the chosen method) on the day nearest to the photo, within a week
    let fat: { date: string; v: number } | null = null;
    for (const p of this.data.bfSeries()) {
      const gap = Math.abs(daysBetween(date, p.date));
      if (gap <= 7 && (!fat || gap < Math.abs(daysBetween(date, fat.date)))) fat = p;
    }
    if (!best && !fat) return { measDate: date, rows: [] };
    const v = best?.values ?? {};
    const rows = M_SECTIONS.flatMap(sectionIds)
      .filter((id) => v[id] !== undefined)
      .map((id) => ({ label: labelOf(this.i18n, id), value: `${this.i18n.num(v[id], 1)} ${this.i18n.t('unit.cm')}`, color: METRIC_COLOR.measure as string }));
    if (v[BF_KEY] !== undefined) rows.unshift({ label: this.i18n.t('bd.bfv.title'), value: `${this.i18n.num(v[BF_KEY], 1)}%`, color: METRIC_COLOR.bodyfat });
    if (fat) rows.unshift({ label: this.i18n.t('body.bf'), value: `${this.i18n.num(fat.v, 1)}%`, color: METRIC_COLOR.bodyfat });
    return { measDate: best?.date ?? fat!.date, rows };
  }

  protected readonly sides = computed(() => {
    const a = this.a();
    const b = this.b();
    return [
      { key: 'a', title: this.i18n.t('bd.pc.before'), date: a, url: this.urlA(), ...this.measureFor(a) },
      { key: 'b', title: this.i18n.t('bd.pc.after'), date: b, url: this.urlB(), ...this.measureFor(b) },
    ];
  });
}
