import { ChangeDetectionStrategy, Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../core/i18n.service';
import { Icon } from '../../shared/icon';
import { PageHeader } from '../../shared/page-header';
import { GoalPage } from '../goal/goal';

/** Sub-page of the old single Goal page; shares its logic. */
@Component({
  selector: 'app-plan-macros',
  imports: [TPipe, Icon, FormsModule, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './plan-macros.html',
  styleUrl: '../goal/goal.scss',
})
export class PlanMacrosPage extends GoalPage {}
