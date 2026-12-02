import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { addDays, daysBetween, isoDate } from '../core/data.service';
import { I18n, TPipe } from '../core/i18n.service';
import { DrumPicker } from './drum';
import { Sheet } from './sheet';

const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0') + ':00');

export interface MealOption {
  id: string;
  label: string;
  hour: number;
}

/**
 * Pick a date (±90 days around today) and either an hour (00:00–23:00) or a meal slot when `meals` is provided.
 * Output payload: `{ date: 'yyyy-mm-dd', hour: number, mealId?: string }`.
 */
@Component({
  selector: 'app-date-time-sheet',
  imports: [Sheet, DrumPicker, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-sheet [title]="title() || ('pick.dateTime' | t)" (closed)="closed.emit()">
      <div class="drums">
        <app-drum class="days" [items]="dayLabels()" [(index)]="dayIdx" [label]="'pick.dayAria' | t" />
        @if (mealLabels().length) {
          <app-drum class="hours" [items]="mealLabels()" [(index)]="mealIdx" [label]="'fl.mealsTitle' | t" />
        } @else {
          <app-drum class="hours" [items]="hours" [(index)]="hourIdx" [label]="'pick.hourAria' | t" />
        }
      </div>
      <div class="actions">
        <button class="btn primary block" (click)="picked.emit(value())">{{ 'pick.select' | t }}</button>
        @if (secondaryLabel()) {
          <button class="btn block" (click)="secondary.emit(value())">{{ secondaryLabel() }}</button>
        }
      </div>
    </app-sheet>
  `,
  styles: `
    .drums {
      display: flex;
      gap: 10px;
    }
    .days {
      flex: 3;
    }
    .hours {
      flex: 2;
    }
    .actions {
      display: grid;
      gap: 8px;
      margin-top: 14px;
    }
  `,
})
export class DateTimeSheet {
  private readonly i18n = inject(I18n);

  /** Initial date, ISO yyyy-mm-dd. */
  readonly date = input.required<string>();
  /** Initial hour 0–23. */
  readonly hour = input(12);
  /** Optional meal slots: when non-empty, replaces the hour drum with meal names. */
  readonly meals = input<MealOption[]>([]);
  readonly mealId = input<string | null>(null);
  readonly title = input('');
  /** Label of the optional second button (e.g. "Log to this date and time"). */
  readonly secondaryLabel = input('');

  readonly picked = output<{ date: string; hour: number; mealId?: string }>();
  readonly secondary = output<{ date: string; hour: number; mealId?: string }>();
  readonly closed = output<void>();

  protected readonly hours = HOURS;
  protected readonly mealLabels = computed(() => this.meals().map((m) => m.label));
  private readonly today = isoDate(new Date());

  /** Today ±90 days; widened when the given date lies outside. */
  protected readonly days = computed(() => {
    const d = this.date();
    const first = addDays(this.today, -90);
    const last = addDays(this.today, 90);
    const from = d < first ? d : first;
    const to = d > last ? d : last;
    const out: string[] = [];
    for (let n = daysBetween(from, to), i = 0; i <= n; i++) out.push(addDays(from, i));
    return out;
  });

  protected readonly dayLabels = computed(() =>
    this.days().map((iso) => {
      const off = daysBetween(this.today, iso);
      if (off === -1) return this.i18n.t('pick.yesterday');
      if (off === 0) return this.i18n.t('pick.today');
      if (off === 1) return this.i18n.t('pick.tomorrow');
      return this.i18n.date(iso, { weekday: 'short', day: 'numeric', month: 'short' });
    }),
  );

  protected readonly dayIdx = linkedSignal(() => Math.max(0, this.days().indexOf(this.date())));
  protected readonly hourIdx = linkedSignal(() => Math.max(0, Math.min(23, Math.round(this.hour()))));
  protected readonly mealIdx = linkedSignal(() => {
    const list = this.meals();
    const id = this.mealId();
    const i = id ? list.findIndex((m) => m.id === id) : -1;
    return i >= 0 ? i : 0;
  });

  protected value(): { date: string; hour: number; mealId?: string } {
    const date = this.days()[this.dayIdx()] ?? this.date();
    const list = this.meals();
    if (list.length) {
      const m = list[this.mealIdx()] ?? list[0];
      return { date, hour: m.hour, mealId: m.id };
    }
    return { date, hour: this.hourIdx() };
  }
}
