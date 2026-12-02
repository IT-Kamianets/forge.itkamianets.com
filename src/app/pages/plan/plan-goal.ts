import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TPipe } from '../../core/i18n.service';
import { Icon } from '../../shared/icon';
import { PageHeader } from '../../shared/page-header';
import { GoalPage } from '../goal/goal';

/** Sub-page of the old single Goal page; shares its logic. `?new=1` offers to restart the goal from today's trend weight. */
@Component({
  selector: 'app-plan-goal',
  imports: [TPipe, Icon, FormsModule, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './plan-goal.html',
  styleUrl: '../goal/goal.scss',
})
export class PlanGoalPage extends GoalPage {
  private readonly router = inject(Router);
  readonly new = input<string>();

  protected isNew() {
    return !!this.new();
  }

  /** The goal's start becomes today's trend weight and date. */
  protected startNew() {
    this.setGoal({ startKg: Math.round(this.data.trendKg() * 10) / 10, startDate: this.data.today });
    this.router.navigate(['/plan']);
  }
}
