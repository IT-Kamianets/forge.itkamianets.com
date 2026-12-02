import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';
import { TPipe } from '../core/i18n.service';
import { DrumPicker } from './drum';
import { Sheet } from './sheet';

const pad = (n: number) => String(n).padStart(2, '0');
const HH = Array.from({ length: 24 }, (_, i) => pad(i));
const MM = Array.from({ length: 60 }, (_, i) => pad(i));

/**
 * Pick a time of day with two drums (HH 00–23, mm 00–59).
 * `<app-time-sheet [time]="'08:30'" (picked)="t = $event" (closed)="close()" />`  → `picked` emits "HH:mm".
 */
@Component({
  selector: 'app-time-sheet',
  imports: [Sheet, DrumPicker, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-sheet [title]="title() || ('pick.time' | t)" (closed)="closed.emit()">
      <div class="drums">
        <app-drum class="col" [items]="hh" [(index)]="h" [label]="'pick.hourAria' | t" />
        <span class="colon" aria-hidden="true">:</span>
        <app-drum class="col" [items]="mm" [(index)]="m" [label]="'pick.minuteAria' | t" />
      </div>
      <div class="actions">
        <button class="btn primary block" (click)="picked.emit(value())">{{ 'pick.select' | t }}</button>
      </div>
    </app-sheet>
  `,
  styles: `
    .drums {
      display: flex;
      align-items: center;
      gap: 6px;
      max-width: 280px;
      margin: 0 auto;
    }
    .col {
      flex: 1;
    }
    .colon {
      font-size: 22px;
      font-weight: 750;
      color: var(--ink-3);
    }
    .actions {
      margin-top: 14px;
    }
  `,
})
export class TimeSheet {
  /** Initial time, "HH:mm". */
  readonly time = input('12:00');
  readonly title = input('');
  readonly picked = output<string>();
  readonly closed = output<void>();

  protected readonly hh = HH;
  protected readonly mm = MM;
  protected readonly h = linkedSignal(() => this.parse()[0]);
  protected readonly m = linkedSignal(() => this.parse()[1]);

  private parse(): [number, number] {
    const [a, b] = this.time().split(':').map((x) => parseInt(x, 10));
    return [Math.max(0, Math.min(23, a || 0)), Math.max(0, Math.min(59, b || 0))];
  }

  protected value(): string {
    return `${pad(this.h())}:${pad(this.m())}`;
  }
}
