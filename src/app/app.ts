import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { METRIC_COLOR } from './core/colors';
import { DataService } from './core/data.service';
import { I18n, TPipe } from './core/i18n.service';
import { UiService } from './core/ui.service';
import { Icon } from './shared/icon';
import { Sheet } from './shared/sheet';

interface Shortcut {
  icon: string;
  label: string;
  url: string;
  params: Record<string, string>;
  /** Colour of what the shortcut opens (none: plain ink). */
  color?: string;
}

/** Tabs that show the floating search pill (Food log only). */
const PILL_TABS = ['/food'];
/** Page padding that keeps content clear of the pill (read by `.page` in styles.scss). */
const PILL_PAD = '76px';
/** Larger padding while the diary's selection bar (taller than the pill) is up. */
const SELBAR_PAD = '132px';
/** Smallest scroll movement (px) that shows or hides the pill. */
const SCROLL_STEP = 6;

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, Sheet, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:scroll)': 'onScroll()' },
  template: `
    <router-outlet />

    @if (showNav()) {
      <div class="pill" [class.off]="!showPill()" [attr.inert]="showPill() ? null : ''">
        <button class="pill-main" (click)="openAdd('search')" [attr.aria-label]="'fl.search' | t">
          <app-icon name="search" [size]="19" />
          <span>{{ 'fl.search' | t }}</span>
        </button>
        <button class="pill-btn" (click)="openAdd('scan')" [attr.aria-label]="'fl.scanAria' | t"><app-icon name="scan" [size]="19" /></button>
        <button class="pill-btn dark" (click)="openAdd('describe')" [attr.aria-label]="'fl.describeAria' | t">
          <app-icon name="lines" [size]="19" />
        </button>
      </div>

      <nav class="tabs">
        @for (tab of tabs; track tab.path; let i = $index) {
          @if (i === 2) {
            <button class="plus" (click)="ui.quickOpen.set(true)" [attr.aria-label]="'fl.shortcuts' | t">
              <app-icon name="plus" [size]="26" [stroke]="2.4" />
            </button>
          }
          <a [routerLink]="tab.path" routerLinkActive="on" class="tab">
            <app-icon [name]="tab.icon" [size]="22" />
            <span>{{ tab.label | t }}</span>
          </a>
        }
      </nav>
    }

    @if (ui.quickOpen()) {
      <app-sheet [title]="'fl.shortcuts' | t" (closed)="ui.quickOpen.set(false)">
        <div class="quick">
          @for (s of squares; track s.label) {
            <button class="qa" (click)="go(s)">
              <app-icon [name]="s.icon" [size]="24" [style.color]="s.color" />
              <span>{{ s.label | t }}</span>
            </button>
          }
        </div>
        <div class="card qlist">
          @for (s of rows; track s.label) {
            <button class="list-row qrow" (click)="go(s)">
              <span class="row"><app-icon [name]="s.icon" [size]="19" [style.color]="s.color" />{{ s.label | t }}</span>
              <app-icon name="right" [size]="17" />
            </button>
          }
        </div>
      </app-sheet>
    }
  `,
  styles: `
    .tabs {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 20;
      display: grid;
      grid-template-columns: 1fr 1fr 72px 1fr 1fr;
      align-items: center;
      height: calc(var(--nav-h) + env(safe-area-inset-bottom));
      padding: 0 max(8px, calc((100vw - 560px) / 2)) env(safe-area-inset-bottom);
      background: var(--surface);
      border-top: 1px solid var(--line);
    }
    .tab {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 3px;
      color: var(--ink-3);
      text-decoration: none;
      font-size: 11.5px;
      font-weight: 600;
      height: 100%;
    }
    .tab.on {
      color: var(--ink);
    }
    .plus {
      justify-self: center;
      width: 50px;
      height: 50px;
      border-radius: 50%;
      border: 0;
      display: grid;
      place-items: center;
      background: var(--accent);
      color: var(--on-accent);
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
    }

    /* floating search pill above the bar */
    .pill {
      position: fixed;
      left: 50%;
      bottom: calc(var(--nav-h) + env(safe-area-inset-bottom) + 10px);
      width: min(528px, calc(100% - 32px));
      z-index: 19;
      display: flex;
      align-items: center;
      gap: 6px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--surface);
      box-shadow: 0 6px 24px rgba(0, 0, 0, 0.1);
      padding: 5px 5px 5px 4px;
      transform: translateX(-50%);
      transition:
        opacity 0.25s ease,
        transform 0.35s ease,
        visibility 0s;
    }
    .pill.off {
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transform: translateX(-50%) translateY(18px) scale(0.92);
      transition:
        opacity 0.25s ease,
        transform 0.35s ease,
        visibility 0s 0.35s;
    }
    .pill-main {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 10px;
      border: 0;
      background: none;
      padding: 8px 8px 8px 14px;
      color: var(--ink-3);
      font-size: 15px;
      text-align: left;
      span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
    .pill-btn {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border: 0;
      border-radius: 50%;
      background: var(--surface-2);
      color: var(--ink);
      flex: none;
    }
    .pill-btn.dark {
      background: var(--accent);
      color: var(--on-accent);
    }

    /* shortcuts sheet */
    .quick {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 14px;
    }
    .qa {
      border: 0;
      border-radius: 16px;
      background: var(--surface);
      box-shadow: var(--shadow);
      min-height: 68px;
      padding: 10px 14px;
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 12px;
      font-size: 15px;
      font-weight: 600;
      text-align: left;
      color: var(--ink);
      app-icon {
        flex: none;
      }
    }
    .qlist {
      padding: 2px 14px;
      margin-bottom: 6px;
    }
    .qrow {
      width: 100%;
      border-left: 0;
      border-right: 0;
      border-top: 0;
      background: none;
      font-size: 15px;
      color: var(--ink);
      text-align: left;
      .row {
        gap: 12px;
      }
    }
  `,
})
export class App {
  protected readonly i18n = inject(I18n);
  protected readonly data = inject(DataService);
  protected readonly ui = inject(UiService);
  private readonly router = inject(Router);
  private readonly url = signal('');
  /** False while the user scrolls down on a page that hides the pill. */
  private readonly scrolledUp = signal(true);
  private lastY = 0;

  protected readonly tabs = [
    { path: '/overview', icon: 'overview', label: 'nav.overview' },
    { path: '/food', icon: 'food', label: 'nav.food' },
    { path: '/plan', icon: 'goal', label: 'nav.plan' },
    { path: '/profile', icon: 'more', label: 'fl.more' },
  ];

  // food search / barcode / describe live on the floating pill, so they are not repeated here
  protected readonly squares: Shortcut[] = [
    { icon: 'bolt', label: 'fl.sc.quick', url: '/food', params: { add: 'quick' }, color: METRIC_COLOR.intake },
    { icon: 'scale', label: 'fl.sc.weight', url: '/weight/scale', params: { add: '1' }, color: METRIC_COLOR.scale },
    { icon: 'ruler', label: 'fl.sc.metrics', url: '/body', params: { add: '1' }, color: METRIC_COLOR.measure },
    { icon: 'camera', label: 'fl.sc.photo', url: '/photos', params: { add: '1' } },
  ];

  protected readonly rows: Shortcut[] = [
    { icon: 'book', label: 'fl.sc.recipes', url: '/food', params: { add: 'recipes' }, color: METRIC_COLOR.intake },
    { icon: 'food', label: 'fl.sc.library', url: '/food', params: { add: 'library' }, color: METRIC_COLOR.intake },
  ];

  private readonly path = computed(() => this.url().split('?')[0]);
  protected readonly showNav = computed(() => !this.url().startsWith('/welcome') && this.data.onboarded());
  private readonly onPillTab = computed(() => this.showNav() && PILL_TABS.includes(this.path()));
  private readonly addOpen = computed(() => /[?&]add=/.test(this.url()));

  /** Pinned on the diary; on the other tabs it hides while scrolling down. Never over a selection bar, the add sheet or a detail page. */
  protected readonly showPill = computed(
    () => this.onPillTab() && !this.ui.diaryBusy() && !this.addOpen() && (this.path() === '/food' || this.scrolledUp()),
  );

  constructor() {
    this.router.events.subscribe((e) => {
      if (e instanceof NavigationEnd) {
        this.url.set(e.urlAfterRedirects);
        this.scrolledUp.set(true);
        this.lastY = 0;
      }
    });
    document.documentElement.lang = this.i18n.lang();
    effect(() => {
      const t = this.data.theme();
      if (t === 'system') document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', t);
    });
    // pages leave room for the pill through this variable
    effect(() => {
      const pad = !this.onPillTab() ? '0px' : this.ui.diaryBusy() ? SELBAR_PAD : PILL_PAD;
      document.documentElement.style.setProperty('--float-pad', pad);
    });
  }

  protected onScroll() {
    const y = window.scrollY;
    const dy = y - this.lastY;
    if (Math.abs(dy) < SCROLL_STEP) return;
    this.lastY = y;
    this.scrolledUp.set(dy < 0 || y < 24);
  }

  /** Opens the add sheet; from other tabs on today, on the diary on the day being shown. */
  protected openAdd(add: string) {
    this.navigate('/food', { add });
  }

  protected go(s: Shortcut) {
    this.ui.quickOpen.set(false);
    this.navigate(s.url, s.params);
  }

  private navigate(url: string, params: Record<string, string>) {
    const q: Record<string, string | number> = { ...params, t: Date.now() };
    // a fresh "t" makes the target page react even when it is already open
    if (url === '/food' && this.path() !== '/food') q['date'] = this.data.today;
    this.router.navigate([url], { queryParams: q });
  }
}
