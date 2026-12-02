import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** 270° ring; the centre is projected content. `ratio` 0..1 is how much is filled; calorie colour unless `color` says otherwise. */
@Component({
  selector: 'app-kcal-ring',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 128 128" aria-hidden="true">
      <circle cx="64" cy="64" [attr.r]="R" class="track" [attr.stroke-dasharray]="len + ' 999'" />
      <circle cx="64" cy="64" [attr.r]="R" class="fill" [style.stroke]="color()" [attr.stroke-dasharray]="dash()" />
    </svg>
    <div class="center"><ng-content /></div>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      width: var(--ring, 140px);
      height: var(--ring, 140px);
    }
    svg {
      width: 100%;
      height: 100%;
      transform: rotate(135deg);
    }
    circle {
      fill: none;
      stroke-width: 10;
      stroke-linecap: round;
    }
    .track {
      stroke: var(--track);
    }
    .fill {
      transition: stroke-dasharray 0.6s cubic-bezier(0.2, 0.7, 0.2, 1);
    }
    .center {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
  `,
})
export class KcalRing {
  readonly ratio = input(0);
  /** Ring colour: calories by default. */
  readonly color = input('var(--kcal)');
  protected readonly R = 54;
  protected readonly len = Math.PI * 1.5 * 54;
  protected readonly dash = computed(() => `${this.len * Math.max(0, Math.min(1, this.ratio()))} ${this.len * 2}`);
}
