import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { Icon } from '../../shared/icon';
import { PageHeader } from '../../shared/page-header';
import { OverviewCustomize, normaliseOverviewState } from './customize';
import { DashBody, DashInsights, DashNutrition } from './dash-sections';
import { Hero } from './hero';

/**
 * Home tab. The check-in chip is always on top; below it the sections follow the order and
 * visibility chosen in Customise (`/overview?customize=1` opens that sheet).
 */
@Component({
  selector: 'app-overview',
  imports: [
    TPipe,
    Icon,
    PageHeader,
    Hero,
    DashInsights,
    DashBody,
    DashNutrition,
    OverviewCustomize,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './overview.html',
  styleUrl: './overview.scss',
})
export class OverviewPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  private readonly router = inject(Router);
  protected readonly customizing = signal(false);
  /** `?customize=1` (from Profile) opens the customise sheet. */
  readonly customize = input<string>();

  protected readonly sections = computed(() => this.data.dashSections().filter((s) => s.visible).map((s) => s.id));

  constructor() {
    normaliseOverviewState(this.data);
    effect(() => {
      if (this.customize()) this.customizing.set(true);
    });
  }

  protected closeCustomize() {
    this.customizing.set(false);
    if (this.customize()) this.router.navigate([], { queryParams: { customize: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }
}
