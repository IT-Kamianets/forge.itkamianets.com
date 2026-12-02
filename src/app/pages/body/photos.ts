import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Photo, Pose } from '../../core/models';
import { Icon } from '../../shared/icon';
import { groupByMonth } from '../../shared/month-groups';
import { PageHeader } from '../../shared/page-header';
import { Sheet } from '../../shared/sheet';
import { Silhouette } from '../../shared/silhouette';
import { BODY_STYLES, DateStepper, METRIC_COLOR } from './body-shared';

/** Full-screen photo. */
@Component({
  selector: 'app-photo-viewer',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="v" (click)="closed.emit()" role="dialog" [attr.aria-label]="caption()">
      <img [src]="url()" alt="" />
      <div class="cap">{{ caption() }}</div>
      <button class="x icon-btn" (click)="closed.emit()" aria-label="×"><app-icon name="close" [size]="20" /></button>
    </div>
  `,
  styles: `
    .v { position: fixed; inset: 0; z-index: 70; background: rgba(0, 0, 0, 0.94); display: flex; align-items: center; justify-content: center; }
    img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .cap { position: absolute; left: 0; right: 0; bottom: calc(16px + env(safe-area-inset-bottom)); text-align: center; color: #fff; font-weight: 600; text-shadow: 0 1px 4px #000; }
    .x { position: absolute; top: calc(12px + env(safe-area-inset-top)); right: 12px; background: rgba(255, 255, 255, 0.16); color: #fff; }
  `,
})
export class PhotoViewer {
  readonly url = input.required<string>();
  readonly caption = input('');
  readonly closed = output<void>();
}

/** Add / edit the photos of one date: one slot per pose, replace or delete each. */
@Component({
  selector: 'app-photo-sheet',
  imports: [Sheet, DateStepper, TPipe, Icon, Silhouette, PhotoViewer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-sheet [title]="'bd.ph.sheet' | t" [tall]="true" (closed)="closed.emit()">
      <app-date-stepper [(value)]="date" />
      <div class="slots">
        @for (p of data.poses(); track p.id) {
          <div class="slot">
            <div class="name">{{ i18n.name(p.name) }}</div>
            <div class="frame">
              @if (urlOf(p); as url) {
                <button class="img" type="button" (click)="view.set({ url: url, cap: i18n.name(p.name) })" [attr.aria-label]="'bd.ph.open' | t"><img [src]="url" alt="" /></button>
              } @else {
                <label class="empty">
                  <app-silhouette [bf]="15" [side]="p.id === 'side'" />
                  <span class="plus"><app-icon name="plus" [size]="18" /></span>
                  <input type="file" accept="image/*" hidden (change)="upload(p, $event)" />
                </label>
              }
              @if (busy() === p.id) {
                <span class="busy">…</span>
              }
            </div>
            @if (has(p)) {
              <div class="btns">
                <label class="btn small-btn">{{ 'bd.ph.replace' | t }}<input type="file" accept="image/*" hidden (change)="upload(p, $event)" /></label>
                @if (confirm() !== p.id) {
                  <button class="icon-btn" style="width:34px;height:34px" (click)="confirm.set(p.id)" [attr.aria-label]="'common.delete' | t"><app-icon name="trash" [size]="15" /></button>
                } @else {
                  <button class="btn small-btn" (click)="remove(p)">{{ 'bd.confirmDelete' | t }}</button>
                }
              </div>
            } @else {
              <div class="btns"><span class="muted small">{{ 'bd.ph.tapToAdd' | t }}</span></div>
            }
          </div>
        }
      </div>
      <button class="link" style="margin:14px 0 4px" (click)="naming.set(true)"><app-icon name="plus" [size]="15" />{{ 'photos.addPose' | t }}</button>
      <p class="muted small" style="margin:6px 0 12px">{{ 'bd.ph.hint' | t }}</p>
      <button class="btn primary block" (click)="closed.emit()">{{ 'common.done' | t }}</button>
    </app-sheet>

    @if (naming()) {
      <app-sheet [title]="'photos.addPose' | t" (closed)="naming.set(false)">
        <label class="field">
          <span>{{ 'photos.poseName' | t }}</span>
          <input class="input" [value]="poseName()" (input)="poseName.set($any($event.target).value)" [placeholder]="'photos.posePlaceholder' | t" />
        </label>
        <button class="btn primary block" [disabled]="!poseName().trim()" (click)="addPose()">{{ 'common.add' | t }}</button>
      </app-sheet>
    }

    @if (view(); as v) {
      <app-photo-viewer [url]="v.url" [caption]="v.cap + ' · ' + i18n.date(date(), { day: 'numeric', month: 'long', year: 'numeric' })" (closed)="view.set(null)" />
    }
  `,
  styles: [
    BODY_STYLES,
    `
    .slots { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 10px; }
    .slot { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .name { font-size: 13px; font-weight: 650; color: var(--ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .frame { position: relative; aspect-ratio: 3 / 4; border-radius: 12px; overflow: hidden; background: var(--surface-2); }
    .img, .empty { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; padding: 0; background: none; display: block; cursor: pointer; }
    .img img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .empty { color: var(--ink-3); }
    .empty app-silhouette { height: 80%; margin: 10% 12% 0; opacity: 0.45; }
    .plus { position: absolute; right: 6px; bottom: 6px; width: 30px; height: 30px; border-radius: 50%; background: var(--accent); color: var(--on-accent); display: grid; place-items: center; }
    .busy { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(0, 0, 0, 0.35); color: #fff; font-size: 24px; }
    .btns { display: flex; gap: 6px; align-items: center; min-height: 34px; }
    .small-btn { padding: 7px 10px; font-size: 13px; cursor: pointer; flex: 1; }
  `,
  ],
})
export class PhotoSheet {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  readonly initialDate = input<string>(this.data.today);
  readonly closed = output<void>();

  protected readonly date = signal(this.data.today);
  protected readonly busy = signal<string | null>(null);
  protected readonly confirm = signal<string | null>(null);
  protected readonly naming = signal(false);
  protected readonly poseName = signal('');
  protected readonly view = signal<{ url: string; cap: string } | null>(null);

  constructor() {
    effect(() => {
      const d = this.initialDate();
      untracked(() => this.date.set(d));
    });
    effect(() => {
      this.date();
      untracked(() => this.confirm.set(null));
    });
  }

  private photosOf(p: Pose): Photo[] {
    return this.data.photos().filter((x) => x.poseId === p.id && x.date === this.date());
  }
  protected has(p: Pose) {
    return this.photosOf(p).length > 0;
  }
  protected urlOf(p: Pose): string | undefined {
    const urls = this.data.photoUrls();
    return this.photosOf(p)
      .map((x) => urls[x.id])
      .filter(Boolean)
      .at(-1);
  }

  protected async upload(p: Pose, ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const old = this.photosOf(p);
    this.busy.set(p.id);
    try {
      await this.data.addPhoto(p.id, file, this.date());
      for (const o of old) await this.data.removePhoto(o.id);
    } finally {
      this.busy.set(null);
    }
  }

  protected async remove(p: Pose) {
    this.confirm.set(null);
    for (const o of this.photosOf(p)) await this.data.removePhoto(o.id);
  }

  protected addPose() {
    const n = this.poseName().trim();
    if (!n) return;
    this.data.addPose(n);
    this.poseName.set('');
    this.naming.set(false);
  }
}

/** Progress photos (§20): dates grouped by month with a thumbnail per pose. */
@Component({
  selector: 'app-photos',
  imports: [TPipe, PageHeader, Icon, RouterLink, PhotoSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <app-page-header [title]="'section.photos' | t" [back]="true">
        <button class="icon-btn raised" (click)="sheet.set(data.today)" [attr.aria-label]="'bd.ph.add' | t"><app-icon name="plus" [size]="18" /></button>
      </app-page-header>
      <div class="actions">
        <a class="chip" routerLink="/photos/compare"><app-icon name="sliders" [size]="15" [style.color]="C.measure" />{{ 'bd.ph.compare' | t }}</a>
      </div>

      <section class="sec" style="margin-top:20px">
        @for (g of groups(); track g.key) {
          <div class="month">{{ g.label }}</div>
          <div class="card hist">
            @for (r of g.items; track r.date) {
              <button class="hrow" (click)="sheet.set(r.date)">
                <span class="d">{{ i18n.date(r.date, { weekday: 'short', day: 'numeric', month: 'short' }) }}</span>
                <span class="thumbs">
                  @for (s of r.slots; track s.pose.id) {
                    <span class="th" [attr.title]="i18n.name(s.pose.name)">
                      @if (s.url) {
                        <img [src]="s.url" alt="" />
                      } @else {
                        {{ initial(s.pose) }}
                      }
                    </span>
                  }
                </span>
              </button>
            }
          </div>
        } @empty {
          <div class="empty-note">
            <b>{{ 'bd.ph.empty' | t }}</b>
            <p class="muted small" style="margin:4px 0 0">{{ 'bd.ph.emptyHint' | t }}</p>
          </div>
        }
      </section>
    </main>

    @if (sheet(); as d) {
      <app-photo-sheet [initialDate]="d" (closed)="sheet.set(null)" />
    }
  `,
  styles: [
    BODY_STYLES,
    `
    .actions { display: flex; gap: 8px; }
    .actions .chip { display: inline-flex; align-items: center; gap: 6px; text-decoration: none; }
    .thumbs { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
    .th { width: 40px; height: 54px; border-radius: 8px; background: var(--surface-2); display: grid; place-items: center; font-weight: 700; color: var(--ink-3); overflow: hidden; font-size: 14px; }
    .th img { width: 100%; height: 100%; object-fit: cover; display: block; }
  `,
  ],
})
export class PhotosPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly C = METRIC_COLOR;
  /** The "+" quick action (`/photos?add=1`) opens the add sheet; `t` is a cache buster. */
  readonly add = input<string>();
  readonly t = input<string>();
  protected readonly sheet = signal<string | null>(null);

  constructor() {
    effect(() => {
      this.t();
      if (this.add()) untracked(() => this.sheet.set(this.data.today));
    });
  }

  protected initial(p: Pose) {
    return this.i18n.name(p.name).slice(0, 1).toUpperCase();
  }

  protected readonly groups = computed(() => {
    const urls = this.data.photoUrls();
    const photos = this.data.photos();
    const dates = [...new Set(photos.map((p) => p.date))];
    const rows = dates.map((date) => ({
      date,
      slots: this.data.poses().map((pose) => ({
        pose,
        url: photos
          .filter((p) => p.date === date && p.poseId === pose.id)
          .map((p) => urls[p.id])
          .filter(Boolean)
          .at(-1),
      })),
    }));
    return groupByMonth(rows, (r) => r.date, this.i18n);
  });
}
