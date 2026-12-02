import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TPipe } from '../../core/i18n.service';
import { PageHeader } from '../../shared/page-header';

/** Static explainer: floor, optimal target and ceiling of a nutrient goal (ink tones: it is about no single nutrient). */
@Component({
  selector: 'app-goals-about',
  imports: [TPipe, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .card {
      margin-top: 10px;
    }
    h3 {
      margin: 0 0 14px;
      font-size: 15px;
      font-weight: 700;
    }
    .diagram {
      position: relative;
      height: 14px;
      border-radius: 7px;
      background: linear-gradient(
        90deg,
        color-mix(in srgb, var(--ink-3) 45%, var(--track)) 0%,
        color-mix(in srgb, var(--ink-3) 45%, var(--track)) 24%,
        var(--ink) 38%,
        var(--ink) 62%,
        var(--ink-2) 76%,
        var(--ink-2) 100%
      );
      margin: 6px 4px 0;
    }
    .stops {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      margin-top: 12px;
      text-align: center;
      font-size: 13px;
      b {
        display: block;
        font-size: 14px;
      }
      .tag {
        display: inline-block;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        margin-bottom: 4px;
      }
    }
    .def {
      display: flex;
      gap: 12px;
      margin-top: 14px;
      .tag {
        flex: none;
        width: 10px;
        height: 10px;
        margin-top: 6px;
        border-radius: 50%;
      }
      p {
        margin: 2px 0 0;
        color: var(--ink-2);
        font-size: 14px;
        line-height: 1.5;
      }
    }
  `,
  template: `
    <main class="page">
      <app-page-header [title]="'dash.aboutGoals' | t" [back]="true" />

      <section class="card">
        <h3>{{ 'dash.rangeTitle' | t }}</h3>
        <div class="diagram"></div>
        <div class="stops">
          <div><i class="tag" style="background:var(--ink-3)"></i><b>{{ 'dash.minimum' | t }}</b><span class="muted">{{ 'dash.floor' | t }}</span></div>
          <div><i class="tag" style="background:var(--ink)"></i><b>{{ 'dash.optimal' | t }}</b><span class="muted">{{ 'dash.target' | t }}</span></div>
          <div><i class="tag" style="background:var(--ink-2)"></i><b>{{ 'dash.maximum' | t }}</b><span class="muted">{{ 'dash.ceiling' | t }}</span></div>
        </div>
      </section>

      <section class="card">
        <div class="def">
          <i class="tag" style="background:var(--ink-3)"></i>
          <div><b>{{ 'dash.minimum' | t }}</b><p>{{ 'dash.minimumText' | t }}</p></div>
        </div>
        <div class="def">
          <i class="tag" style="background:var(--ink)"></i>
          <div><b>{{ 'dash.optimal' | t }}</b><p>{{ 'dash.optimalText' | t }}</p></div>
        </div>
        <div class="def">
          <i class="tag" style="background:var(--ink-2)"></i>
          <div><b>{{ 'dash.maximum' | t }}</b><p>{{ 'dash.maximumText' | t }}</p></div>
        </div>
        <div class="def">
          <i class="tag" style="background:var(--ink-3)"></i>
          <div><b>{{ 'dash.limitOnly' | t }}</b><p>{{ 'dash.limitOnlyText' | t }}</p></div>
        </div>
      </section>
    </main>
  `,
})
export class GoalsAboutPage {}
