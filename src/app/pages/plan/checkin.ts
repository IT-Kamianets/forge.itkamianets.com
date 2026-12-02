import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';

/** Plan: a summary card right after the targets updated (until "Got it"). */
@Component({
  selector: 'app-checkin-section',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data.targetMode() === 'engine') {
      @if (fresh(); as c) {
        <section class="checkin">
          <div class="card fresh">
            <div class="spread">
              <b>{{ 'checkin.updated' | t }} <span class="muted small">· {{ i18n.date(c.date, { day: 'numeric', month: 'short' }) }}</span></b>
              <button class="link strong ok" (click)="data.markCheckInSeen()">{{ 'checkin.ok' | t }}</button>
            </div>
            <div class="cmp">
              @for (k of keys; track k) {
                <div>
                  <span class="label">{{ 'macro.' + k | t }}</span>
                  <b class="num">{{ i18n.num((c.after ?? now())[k]) }}</b>
                  @if (c.before) {
                    <span class="muted small num">{{ 'dash.was' | t: { n: i18n.num(c.before[k]) } }}</span>
                  }
                </div>
              }
            </div>
            <p class="muted small sum">{{ 'checkin.summary' | t: { e: i18n.num(c.expenditure), r: rate() } }}</p>
          </div>
        </section>
      }
    }
  `,
  styles: `
    .checkin {
      margin-bottom: 14px;
    }
    .fresh {
      padding: 12px 14px;
    }
    .ok {
      min-height: 44px;
      margin: -10px -6px -10px 0;
      padding: 0 6px;
    }
    .cmp {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin-top: 4px;
      div {
        display: flex;
        flex-direction: column;
      }
      b {
        font-size: 18px;
        font-family: var(--display);
        font-stretch: 112%;
      }
    }
    .sum {
      margin: 8px 0 0;
    }
  `,
})
export class CheckInSection {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  protected readonly keys = ['kcal', 'protein', 'fat', 'carbs'] as const;
  protected readonly fresh = computed(() => {
    const c = this.data.lastCheckIn();
    return c && !c.seen ? c : null;
  });
  protected readonly now = computed(() => this.data.engineTargets());
  protected readonly rate = computed(() => {
    const r = this.data.weeklyRateKg();
    return (r > 0 ? '+' : '') + this.i18n.num(r, 2);
  });
}
