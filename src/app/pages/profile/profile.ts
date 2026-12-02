import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { METRIC_COLOR, tint } from '../../core/colors';
import { DataService, isoDate } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Theme } from '../../core/models';
import { saveTextFile } from '../../core/native';
import { SavedState } from '../../core/persistence';
import { Icon } from '../../shared/icon';
import { PageHeader } from '../../shared/page-header';
import { Sheet } from '../../shared/sheet';

/** Profile tab: who I am, how the app looks, section settings, my data. */
@Component({
  selector: 'app-profile',
  imports: [TPipe, Icon, RouterLink, PageHeader, Sheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <app-page-header [title]="'mo.title' | t" />

      <a class="card me" routerLink="/profile/me">
        <span class="avatar">{{ data.profile().sex === 'female' ? '👩' : '👨' }}</span>
        <span class="who">
          <b>{{ 'mo.hero' | t }}</b>
          <span class="muted small">
            {{ 'profile.sex.' + data.profile().sex | t }}, {{ data.age() }} {{ 'profile.yearsShort' | t }} · {{ data.profile().heightCm }} {{ 'unit.cm' | t }} ·
            {{ 'profile.daily.' + data.profile().activity | t }}
          </span>
        </span>
        <app-icon name="right" [size]="18" />
      </a>

      <div class="group-title">{{ 'mo.dataProfile' | t }}</div>
      <div class="card rows">
        <a class="row-link" [routerLink]="['/overview']" [queryParams]="{ customize: 1 }">
          <span><span class="ic" [style.background]="tint('var(--ink-2)')" [style.color]="'var(--ink-2)'"><app-icon name="overview" [size]="17" /></span>{{ 'mo.customize' | t }}</span><app-icon name="right" [size]="16" />
        </a>
        <a class="row-link" routerLink="/data">
          <span><span class="ic" [style.background]="tint(C.intake)" [style.color]="C.intake"><app-icon name="note" [size]="17" /></span>{{ 'mo.dataMgr' | t }}</span><app-icon name="right" [size]="16" />
        </a>
        <a class="row-link" routerLink="/weight/scale">
          <span><span class="ic" [style.background]="tint(C.weight)" [style.color]="C.weight"><app-icon name="scale" [size]="17" /></span>{{ 'mo.scale' | t }}</span><app-icon name="right" [size]="16" />
        </a>
      </div>

      <div class="group-title">{{ 'profile.look' | t }}</div>
      <div class="themes">
        @for (th of themes; track th) {
          <button class="theme" [class.on]="data.theme() === th" (click)="data.theme.set(th)" [attr.aria-label]="'settings.theme.' + th | t">
            <span class="preview" [attr.data-t]="th">
              <span class="pv-half light"><i></i><i></i><i></i></span>
              <span class="pv-half dark"><i></i><i></i><i></i></span>
            </span>
            <span class="small">{{ 'settings.theme.' + th | t }}</span>
          </button>
        }
      </div>
      <div class="seg" style="margin-top:10px">
        <button [class.on]="i18n.lang() === 'uk'" (click)="i18n.setLang('uk')">Українська</button>
        <button [class.on]="i18n.lang() === 'en'" (click)="i18n.setLang('en')">English</button>
      </div>

      <div class="group-title">{{ 'mo.settings' | t }}</div>
      <div class="card rows">
        <a class="row-link" [routerLink]="['/food']" [queryParams]="{ view: 1 }">
          <span><span class="ic" [style.background]="tint(C.intake)" [style.color]="C.intake"><app-icon name="food" [size]="17" /></span>{{ 'profile.setDiary' | t }}</span><app-icon name="right" [size]="16" />
        </a>
        <a class="row-link" routerLink="/plan/macros">
          <span><span class="ic" [style.background]="tint(C.intake)" [style.color]="C.intake"><app-icon name="refresh" [size]="17" /></span>{{ 'profile.setTargets' | t }}</span><app-icon name="right" [size]="16" />
        </a>
      </div>

      <div class="group-title">{{ 'settings.data' | t }}</div>
      <div class="card rows">
        <button class="row-link" (click)="exportData()">
          <span><app-icon name="upload" [size]="18" />{{ 'settings.export' | t }}</span><app-icon name="right" [size]="16" />
        </button>
        <label class="row-link">
          <span><app-icon name="download" [size]="18" />{{ 'settings.import' | t }}</span><app-icon name="right" [size]="16" />
          <input type="file" accept="application/json,.json" hidden (change)="importData($event)" />
        </label>
        @if (!confirmReset()) {
          <button class="row-link danger" (click)="confirmReset.set(true)">
            <span><app-icon name="trash" [size]="18" />{{ 'settings.reset' | t }}</span>
          </button>
        } @else {
          <div class="confirm">
            <p class="small">{{ 'settings.resetConfirm' | t }}</p>
            <div class="grid-2">
              <button class="btn block" (click)="confirmReset.set(false)">{{ 'common.cancel' | t }}</button>
              <button class="btn primary block" (click)="data.resetAll()">{{ 'settings.resetYes' | t }}</button>
            </div>
          </div>
        }
      </div>
      @if (importMsg()) {
        <p class="small">{{ importMsg() }}</p>
      }
      @if (pending(); as p) {
        <app-sheet [title]="'settings.import' | t" (closed)="pending.set(null)">
          <p>{{ 'settings.importAsk' | t: { date: i18n.date(p.date, { day: 'numeric', month: 'long', year: 'numeric' }) } }}</p>
          <div class="sheet-btns">
            <button class="btn primary block" (click)="confirmImport()">{{ 'settings.importYes' | t }}</button>
            <button class="btn block" (click)="pending.set(null)">{{ 'common.cancel' | t }}</button>
          </div>
        </app-sheet>
      }

      <p class="muted small about">{{ 'profile.about' | t }}</p>
    </main>
  `,
  styles: `
    .me {
      display: flex;
      align-items: center;
      gap: 12px;
      color: inherit;
      text-decoration: none;
    }
    .avatar {
      width: 48px;
      height: 48px;
      border-radius: 50%;
      background: var(--surface-2);
      display: grid;
      place-items: center;
      font-size: 24px;
    }
    .who {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .group-title {
      font-weight: 700;
      font-size: 16px;
      margin: 22px 2px 8px;
    }
    .themes {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
    }
    .theme {
      border: 2px solid transparent;
      background: var(--surface);
      box-shadow: var(--shadow);
      border-radius: 16px;
      padding: 8px 8px 6px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      align-items: center;
      &.on {
        border-color: var(--ink);
      }
    }
    .preview {
      width: 100%;
      height: 56px;
      border-radius: 10px;
      overflow: hidden;
      display: flex;
      border: 1px solid var(--line);
    }
    .pv-half {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 8px 6px;
      i {
        display: block;
        height: 6px;
        border-radius: 3px;
      }
      i:nth-child(2) {
        width: 70%;
      }
      i:nth-child(3) {
        width: 45%;
      }
    }
    /* the previews show each theme's own look, so they are fixed colours on purpose */
    .light {
      background: #f4f5f7;
      i {
        background: #d9dce3;
      }
    }
    .dark {
      background: #15161a;
      i {
        background: #3a3d45;
      }
    }
    .preview[data-t='light'] .dark,
    .preview[data-t='dark'] .light {
      display: none;
    }
    .rows {
      padding: 2px 14px;
    }
    .ic {
      width: 30px;
      height: 30px;
      border-radius: 9px;
      display: inline-grid;
      place-items: center;
      flex: none;
    }
    .row-link {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 13px 0;
      min-height: 48px;
      border: 0;
      border-bottom: 1px solid var(--line);
      background: none;
      color: inherit;
      text-decoration: none;
      font-size: 15px;
      cursor: pointer;
      text-align: left;
      &:last-child {
        border-bottom: 0;
      }
      > span {
        display: inline-flex;
        align-items: center;
        gap: 10px;
      }
      &.danger {
        color: var(--danger);
      }
    }
    .confirm {
      padding: 10px 0;
    }
    .sheet-btns {
      display: grid;
      gap: 8px;
      margin-top: 6px;
    }
    .about {
      margin-top: 22px;
      text-align: center;
    }
  `,
})
export class ProfilePage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly themes: Theme[] = ['system', 'light', 'dark'];
  protected readonly C = METRIC_COLOR;
  protected readonly tint = tint;
  protected readonly confirmReset = signal(false);
  protected readonly importMsg = signal('');

  /** A backup that was read and waits for the user's yes before it replaces the data. */
  protected readonly pending = signal<{ date: string; state: SavedState } | null>(null);

  protected async exportData() {
    saveTextFile(`diet-backup-${this.data.today}.json`, await this.data.exportJson());
  }

  protected async importData(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.importMsg.set('');
    try {
      this.pending.set(this.data.parseBackup(await file.text(), isoDate(new Date(file.lastModified))));
    } catch {
      this.importMsg.set(this.i18n.t('settings.importFail'));
    }
    input.value = ''; // the same file can be picked again
  }

  protected async confirmImport() {
    const p = this.pending();
    this.pending.set(null);
    if (!p) return;
    try {
      await this.data.importBackup(p.state);
      this.importMsg.set(this.i18n.t('settings.importOk'));
    } catch {
      this.importMsg.set(this.i18n.t('settings.importFail'));
    }
  }
}
