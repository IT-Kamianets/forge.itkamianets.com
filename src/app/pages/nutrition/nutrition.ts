import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Icon } from '../../shared/icon';
import { PageHeader } from '../../shared/page-header';
import { MacroHistory } from '../history/macro-history';
import { NutrientBar } from './nutrient-bar';
import { NUTRITION_GROUPS, NutrientInfo } from './nutrient-info';


/** All nutrients of today: a macro chart over any period, then category cards with one row per nutrient. */
@Component({
  selector: 'app-nutrition-page',
  imports: [TPipe, RouterLink, PageHeader, MacroHistory, NutrientBar, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .card {
      margin-top: 10px;
    }
    .head {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 10px;
      font-weight: 700;
      font-size: 15px;
    }
    .subhead {
      margin: 10px 0 4px;
      padding-top: 10px;
      border-top: 1px solid var(--line);
      font-size: 12px;
      font-weight: 650;
      color: var(--ink-3);
      letter-spacing: 0.03em;
      text-transform: uppercase;
      &.first {
        margin-top: 0;
        padding-top: 0;
        border-top: 0;
      }
    }
    .marks {
      display: inline-flex;
      gap: 3px;
      flex: none;
    }
    .nm {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .nm .dot {
      width: 8px;
      height: 8px;
    }
    .macros-title {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      margin: 0 2px 10px;
      font-size: 17px;
      font-weight: 750;
      font-family: var(--display);
      font-stretch: 118%;
      .link {
        font-family: 'Inter Variable', system-ui, sans-serif;
        font-stretch: 100%;
        font-size: 14px;
        font-weight: 600;
        color: var(--ink-2);
        text-decoration: none;
        padding: 12px 0 12px 12px;
        margin: -12px 0;
      }
    }
    .nrow {
      display: block;
      padding: 9px 0;
      font-size: 14px;
      color: inherit;
      text-decoration: none;
      > .spread {
        align-items: baseline;
      }
      app-nbar {
        margin-top: 6px;
      }
      .nm {
        min-width: 0;
      }
      .val {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        text-align: right;
        font-size: 13px;
        color: var(--ink-2);
        white-space: nowrap;
        b {
          color: var(--ink);
        }
      }
    }
    .foot {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      margin: 12px 2px 0;
    }
    .swatch {
      display: inline-block;
      width: 16px;
      height: 8px;
      border-radius: 3px;
      background: color-mix(in srgb, var(--ink) 14%, transparent);
    }
    .tick {
      display: inline-block;
      width: 2px;
      height: 10px;
      background: var(--ink);
      opacity: 0.55;
    }
  `,
  template: `
    <main class="page">
      <app-page-header [title]="'dash.nutrition' | t" [sub]="'dash.todaySoFar' | t" [back]="true" />

      <h2 class="sec-title macros-title">{{ 'hist.macros' | t }}<a class="link" routerLink="/history/intake">{{ 'hist.link' | t }}</a></h2>
      <app-macro-history [height]="140" />

      @for (g of groups(); track g.id) {
        <section class="card">
          <div class="head">
            {{ g.title | t }}
          </div>
          @for (s of g.sections; track s.id; let first = $first) {
            @if (s.title) {
              <div class="subhead" [class.first]="first">{{ s.title | t }}</div>
            }
            @for (r of s.rows; track r.key) {
              <a class="nrow" [routerLink]="['/nutrient', r.key]">
                <div class="spread">
                  <span class="nm">{{ info.name(r.key) }}</span>
                  <span class="val num">{{ r.line }}<app-icon class="chev" name="right" [size]="15" /></span>
                </div>
                @if (r.goal.target !== null) {
                  <app-nbar
                    [value]="r.value"
                    [target]="r.goal.target"
                    [min]="r.goal.min"
                    [max]="r.goal.max"
                    [color]="info.color(r.key)"
                  />
                }
              </a>
            }
          }
        </section>
      }
      <p class="muted small foot">
        <span class="swatch"></span>{{ 'nutrients.range' | t }} · <span class="tick"></span>{{ 'nutrients.target' | t }} · {{ 'dash.tapRow' | t }}
      </p>
    </main>
  `,
})
export class NutritionPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly info = inject(NutrientInfo);

  protected readonly groups = computed(() => {
    const today = this.data.today;
    const buildRows = (keys: string[]) =>
      keys
        .filter((k) => this.info.has(k))
        .map((key) => {
          const goal = this.info.goal(key, today);
          const value = this.info.value(today, key);
          return { key, goal, value, line: this.info.line(key, value, goal) };
        });
    return NUTRITION_GROUPS.map((g) => ({
      id: g.id,
      title: g.title,
      colors: g.colors,
      sections: (g.subgroups ?? [{ id: g.id, title: '', keys: g.keys }])
        .map((s) => ({ id: s.id, title: s.title, rows: buildRows(s.keys) }))
        .filter((s) => s.rows.length),
    })).filter((g) => g.sections.length);
  });
}
