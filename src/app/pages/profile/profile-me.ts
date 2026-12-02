import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TPipe } from '../../core/i18n.service';
import { PageHeader } from '../../shared/page-header';
import { parseDec } from '../body/body-shared';
import { GoalPage } from '../goal/goal';

/** User profile (§24b): height, birth date (real date field), sex, movement and workouts for the starting estimate. */
@Component({
  selector: 'app-profile-me',
  imports: [TPipe, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <app-page-header [title]="'profile.title' | t" [back]="true" />

      <section class="card">
        <label class="field">
          <span>{{ 'mo.me.name' | t }}</span>
          <input class="input" autocomplete="given-name" [placeholder]="'welcome.bfPlaceholder' | t" [value]="data.profile().name ?? ''" (change)="setName($any($event.target).value)" />
        </label>
        <div class="grid-2">
          <label class="field">
            <span>{{ 'profile.height' | t }}</span>
            <input class="input num" inputmode="decimal" autocomplete="off" [value]="data.profile().heightCm" (change)="setHeight($any($event.target).value)" />
          </label>
          <label class="field">
            <span>{{ 'mo.me.birth' | t }}</span>
            <input class="input" type="date" [max]="data.today" min="1920-01-01" [value]="data.profile().birthDate ?? ''" (change)="setBirth($any($event.target).value)" />
          </label>
        </div>
        <p class="muted small" style="margin:-4px 0 14px">
          @if (data.profile().birthDate) {
            {{ 'mo.me.age' | t: { n: data.age() } }} · {{ 'mo.me.born' | t: { d: i18n.date(data.profile().birthDate!, { day: 'numeric', month: 'long', year: 'numeric' }) } }}
          } @else {
            {{ 'mo.me.ageNow' | t: { n: data.profile().age } }} · {{ 'mo.me.birthHint' | t }}
          }
        </p>

        <div class="field">
          <span>{{ 'profile.sex' | t }}</span>
          <div class="seg">
            @for (s of sexes; track s) {
              <button [class.on]="data.profile().sex === s" (click)="setProfile({ sex: s })">{{ 'profile.sex.' + s | t }}</button>
            }
          </div>
        </div>
      </section>

      <h2 class="sec-title">{{ 'profile.daily' | t }}</h2>
      <div class="acts">
        @for (a of activities; track a) {
          <button class="act" [class.on]="data.profile().activity === a" (click)="setProfile({ activity: a })">
            <b>{{ 'profile.daily.' + a | t }}</b>
            <span class="muted small">{{ 'mo.act.' + a | t }}</span>
          </button>
        }
      </div>

      <h2 class="sec-title">{{ 'profile.training' | t }}</h2>
      <div class="seg">
        @for (x of exercises; track x) {
          <button [class.on]="data.profile().exercise === x" (click)="setProfile({ exercise: x })">{{ 'profile.training.' + exercises.indexOf(x) | t }}</button>
        }
      </div>

      <p class="muted small" style="margin:14px 2px 0">{{ 'profile.startHint' | t: { kcal: i18n.num(data.startExpenditure()) } }}</p>
    </main>
  `,
  styles: `
    .sec-title {
      margin: 22px 2px 10px;
      font-size: 17px;
      font-weight: 750;
      font-family: var(--display);
      font-stretch: 118%;
    }
    .acts {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .act {
      text-align: left;
      border: 2px solid transparent;
      background: var(--surface);
      box-shadow: var(--shadow);
      border-radius: var(--radius);
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 2px;
      &.on {
        border-color: var(--ink);
      }
    }
  `,
})
export class ProfileMePage extends GoalPage {
  protected setName(text: string) {
    const v = text.trim();
    this.setProfile({ name: v || undefined });
  }

  protected setHeight(text: string) {
    const v = parseDec(text);
    if (v !== null && v >= 80 && v <= 250) this.setProfile({ heightCm: Math.round(v * 10) / 10 });
  }

  /** The age field follows the birth date, so every screen that reads `profile.age` stays right. */
  protected setBirth(iso: string) {
    if (!iso) {
      this.setProfile({ birthDate: undefined });
      return;
    }
    const clamped = iso > this.data.today ? this.data.today : iso;
    this.setProfile({ birthDate: clamped });
    this.setProfile({ age: this.data.age() });
  }
}
