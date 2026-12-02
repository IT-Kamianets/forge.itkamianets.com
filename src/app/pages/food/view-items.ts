import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { groupColor, nutrientColor } from '../../core/colors';
import { DataService } from '../../core/data.service';
import { foodEmoji } from '../../core/foods.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { LogEntry, Target } from '../../core/models';
import { MICROS, MICRO_GROUPS } from '../../core/micros';
import { Bar } from '../../shared/bar';
import { Icon } from '../../shared/icon';

const MACROS = [
  { key: 'protein', per: 4, letter: 'macro.p' },
  { key: 'fat', per: 9, letter: 'macro.f' },
  { key: 'carbs', per: 4, letter: 'macro.c' },
] as const;

/** Emoji tile of a diary entry (quick adds get a bolt). */
export function entryEmoji(data: DataService, e: LogEntry): string {
  return e.quick ? '⚡' : foodEmoji(data.food(e.foodId));
}

/**
 * Full-screen overview of several diary entries: emoji stack, total calories, macro split,
 * share of the day's targets, and the micronutrients the foods report.
 */
@Component({
  selector: 'app-view-items',
  imports: [TPipe, Icon, Bar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'onEscape($event)' },
  template: `
    <section class="overlay" role="dialog">
      <div class="col">
        <header>
          <button class="icon-btn raised" (click)="closed.emit()" [attr.aria-label]="'pick.close' | t"><app-icon name="close" [size]="18" /></button>
          <h2>{{ count() }}</h2>
        </header>

        <div class="stack" aria-hidden="true">
          @for (e of shown(); track $index) {
            <span class="face">{{ e }}</span>
          }
          @if (more() > 0) {
            <span class="face plus">+{{ more() }}</span>
          }
        </div>

        <div class="total">
          <b class="big num">{{ i18n.num(totals().kcal) }}</b>
          <span class="muted">{{ 'fl.vi.total' | t }}</span>
        </div>

        <div class="macros">
          @for (m of macroCols(); track m.key) {
            <div class="mcol">
              <span class="pct" [style.--c]="'var(--' + m.key + ')'">{{ m.pct }}%</span>
              <b class="num">{{ i18n.num(m.grams, 1) }} {{ 'unit.g' | t }}</b>
              <span class="muted small">{{ 'macro.' + m.key | t }}</span>
            </div>
          }
        </div>
        <p class="muted small center">% {{ 'fl.vi.ofCalories' | t }}</p>

        <h3>{{ 'fl.vi.share' | t }}</h3>
        <div class="rings">
          @for (r of rings(); track r.key) {
            <div class="rcol">
              <span class="ring" [style.--p]="r.fill" [style.--c]="'var(--' + r.key + ')'">
                <span class="num">{{ r.pct }}%</span>
              </span>
              <span class="muted small">{{ 'macro.' + r.key | t }}</span>
            </div>
          }
        </div>

        @for (g of groups(); track g.group) {
          <h3 class="gh"><i [style.background]="g.color"></i>{{ 'micro.group.' + g.group | t }}</h3>
          <div class="card rows">
            @for (r of g.rows; track r.key) {
              <div class="nrow">
                <div class="spread">
                  <span>{{ i18n.name(r.name) }}</span>
                  <span class="num">
                    <b>{{ i18n.num(r.value, r.digits) }}</b>
                    @if (r.target) {
                      <span class="muted"> / {{ i18n.num(r.target, r.target < 10 ? 1 : 0) }}</span>
                    }
                    <span class="muted"> {{ i18n.unit(r.unit) }}</span>
                    @if (r.target) {
                      <span class="muted"> · {{ r.pct }}%</span>
                    }
                  </span>
                </div>
                @if (r.target) {
                  <app-bar [value]="r.value" [max]="r.target" [color]="r.color" [height]="4" />
                }
              </div>
            }
          </div>
        } @empty {
          <p class="muted center">{{ 'fl.vi.none' | t }}</p>
        }
      </div>
    </section>
  `,
  styles: `
    .overlay {
      position: fixed;
      inset: 0;
      z-index: 60;
      background: var(--bg);
      overflow-y: auto;
      padding: calc(env(safe-area-inset-top) + 12px) 16px calc(env(safe-area-inset-bottom) + 28px);
      animation: rise 0.2s ease-out;
    }
    .col {
      max-width: 560px;
      margin: 0 auto;
    }
    header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 8px 0 18px;
    }
    h2 {
      margin: 0;
      font-size: 22px;
      font-weight: 800;
    }
    h3 {
      margin: 26px 0 10px;
      font-family: var(--display);
      font-stretch: 112%;
      font-size: 16px;
      font-weight: 750;
    }
    .gh {
      display: flex;
      align-items: center;
      gap: 8px;
      i {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        flex: none;
      }
    }
    .raised {
      background: var(--surface);
      box-shadow: var(--shadow);
    }
    .center {
      text-align: center;
    }
    .stack {
      display: flex;
      justify-content: center;
      margin-bottom: 14px;
    }
    .face {
      width: 46px;
      height: 46px;
      border-radius: 50%;
      background: var(--surface);
      box-shadow: var(--shadow);
      border: 2px solid var(--bg);
      display: grid;
      place-items: center;
      font-size: 22px;
      margin-left: -12px;
      &:first-child {
        margin-left: 0;
      }
      &.plus {
        font-size: 14px;
        font-weight: 700;
        color: var(--ink-2);
        background: var(--surface-2);
      }
    }
    .total {
      display: flex;
      flex-direction: column;
      align-items: center;
      margin-bottom: 18px;
    }
    .macros {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      text-align: center;
    }
    .mcol {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }
    .pct {
      padding: 2px 10px;
      border-radius: 999px;
      font-size: 12.5px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: var(--c);
      background: color-mix(in srgb, var(--c) 14%, transparent);
    }
    .rings {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
    }
    .rcol {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
    }
    .ring {
      --p: 0;
      width: 64px;
      height: 64px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: conic-gradient(var(--c) calc(var(--p) * 360deg), var(--track) 0);
      span {
        width: 52px;
        height: 52px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        background: var(--bg);
        font-size: 13px;
        font-weight: 700;
      }
    }
    .rows {
      padding: 4px 14px;
    }
    .nrow {
      padding: 10px 0;
      border-bottom: 1px solid var(--line);
      display: flex;
      flex-direction: column;
      gap: 6px;
      &:last-child {
        border-bottom: 0;
      }
    }
    @keyframes rise {
      from {
        opacity: 0;
        transform: translateY(24px);
      }
    }
  `,
})
export class ViewItems {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);

  readonly entries = input.required<LogEntry[]>();
  /** The day whose targets the shares are measured against. */
  readonly date = input.required<string>();
  readonly closed = output<void>();

  protected onEscape(ev: Event) {
    if (ev.defaultPrevented) return;
    ev.preventDefault();
    this.closed.emit();
  }

  protected readonly count = computed(() => {
    const n = this.entries().length;
    const cat = new Intl.PluralRules(this.i18n.locale()).select(n);
    return this.i18n.t('fl.foods.' + cat, { n });
  });

  private readonly faces = computed(() => this.entries().map((e) => entryEmoji(this.data, e)));
  protected readonly shown = computed(() => this.faces().slice(0, 5));
  protected readonly more = computed(() => Math.max(0, this.faces().length - 5));

  protected readonly totals = computed(() => this.data.sum(this.entries().map((e) => this.data.entryMacros(e))));

  /** Share of the calories that come from each macro (4/9/4 kcal per gram). */
  protected readonly macroCols = computed(() => {
    const t = this.totals();
    const kcal = MACROS.reduce((s, m) => s + t[m.key] * m.per, 0);
    return MACROS.map((m) => ({ key: m.key, grams: t[m.key], pct: kcal > 0 ? Math.round(((t[m.key] * m.per) / kcal) * 100) : 0 }));
  });

  /** How much of the shown day's targets these foods cover. */
  protected readonly rings = computed(() => {
    const t = this.totals();
    const goal = this.data.targets(this.date());
    return (['kcal', 'protein', 'fat', 'carbs'] as const).map((key) => {
      const ratio = goal[key] > 0 ? t[key] / goal[key] : 0;
      return { key, pct: Math.round(ratio * 100), fill: Math.min(1, ratio) };
    });
  });

  /** Micronutrient groups; only nutrients that at least one food reports. */
  protected readonly groups = computed(() => {
    const date = this.date();
    const entries = this.entries();
    const targets = this.data.microTargets();
    return MICRO_GROUPS.map((group) => ({
      group,
      color: groupColor(group),
      rows: MICROS.filter((m) => m.group === group)
        .filter((m) => entries.some((e) => this.data.entryNutrient(e, m.key) !== null))
        .map((m) => {
          const value = entries.reduce((s, e) => s + (this.data.entryNutrient(e, m.key) ?? 0), 0);
          const tg: Target | undefined = targets[m.key];
          const off = !!(tg as (Target & { off?: boolean }) | undefined)?.off;
          const target = tg && !off ? this.data.targetFor(tg, date) : 0;
          return {
            key: m.key,
            color: nutrientColor(m.key),
            name: m.name,
            unit: m.unit,
            value,
            digits: value >= 100 ? 0 : value >= 10 ? 1 : 2,
            target,
            pct: target > 0 ? Math.round((value / target) * 100) : 0,
          };
        }),
    })).filter((g) => g.rows.length);
  });
}
