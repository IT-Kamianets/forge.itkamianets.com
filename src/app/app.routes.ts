import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { DataService } from './core/data.service';

const onboarded = () => inject(DataService).onboarded() || inject(Router).parseUrl('/welcome');

const page = (path: string, load: () => Promise<any>) => ({ path, canActivate: [onboarded], loadComponent: load });

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'food' },
  { path: 'welcome', loadComponent: () => import('./pages/welcome/welcome').then((m) => m.WelcomePage) },

  // tabs
  page('overview', () => import('./pages/overview/overview').then((m) => m.OverviewPage)),
  page('food', () => import('./pages/food/food').then((m) => m.FoodPage)),
  page('plan', () => import('./pages/plan/plan').then((m) => m.PlanPage)),
  page('profile', () => import('./pages/profile/profile').then((m) => m.ProfilePage)),

  // detail pages
  page('weight', () => import('./pages/body/weight-trend').then((m) => m.WeightTrendPage)),
  page('weight/scale', () => import('./pages/body/scale-weight').then((m) => m.ScaleWeightPage)),
  page('expenditure', () => import('./pages/body/expenditure').then((m) => m.ExpenditurePage)),
  page('body', () => import('./pages/body/full-body').then((m) => m.FullBodyPage)),
  { path: 'body/metrics', redirectTo: 'body' },
  page('body/metric/:id', () => import('./pages/body/metric-history').then((m) => m.MetricHistoryPage)),
  page('body/all/:date', () => import('./pages/body/body-compare').then((m) => m.BodyAllPage)),
  page('body/compare', () => import('./pages/body/body-compare').then((m) => m.BodyComparePage)),
  page('photos', () => import('./pages/body/photos').then((m) => m.PhotosPage)),
  page('photos/compare', () => import('./pages/body/photos-compare').then((m) => m.PhotosComparePage)),
  page('nutrients', () => import('./pages/nutrition/nutrition').then((m) => m.NutritionPage)),
  page('nutrient/:key', () => import('./pages/nutrient/nutrient').then((m) => m.NutrientPage)),
  page('nutrient/:key/day/:date', () => import('./pages/nutrition/nutrient-day').then((m) => m.NutrientDayPage)),
  page('nutrient/:key/goal', () => import('./pages/nutrition/nutrient-goal').then((m) => m.NutrientGoalPage)),
  page('goals/about', () => import('./pages/nutrition/goals-about').then((m) => m.GoalsAboutPage)),
  page('history/:kind', () => import('./pages/history/history').then((m) => m.HistoryPage)),
  page('insights', () => import('./pages/nutrition/insights').then((m) => m.InsightsPage)),
  page('plan/goal', () => import('./pages/plan/plan-goal').then((m) => m.PlanGoalPage)),
  page('plan/macros', () => import('./pages/plan/plan-macros').then((m) => m.PlanMacrosPage)),
  page('plan/history', () => import('./pages/plan/plan-history').then((m) => m.PlanHistoryPage)),
  page('profile/me', () => import('./pages/profile/profile-me').then((m) => m.ProfileMePage)),
  { path: 'profile/edit', redirectTo: 'profile/me' },
  page('data', () => import('./pages/profile/data-manager').then((m) => m.DataManagerPage)),

  // recipes and own foods
  page('recipe/new', () => import('./pages/recipes/recipe-wizard').then((m) => m.RecipeWizardPage)),
  page('recipe/:id/edit', () => import('./pages/recipes/recipe-wizard').then((m) => m.RecipeWizardPage)),
  page('recipe/:id', () => import('./pages/recipes/recipe-view').then((m) => m.RecipeViewPage)),
  page('food/new', () => import('./pages/custom-food/custom-food').then((m) => m.CustomFoodPage)),
  page('food/:id/edit', () => import('./pages/custom-food/custom-food').then((m) => m.CustomFoodPage)),

  { path: 'goal', redirectTo: 'plan' },
  { path: '**', redirectTo: 'food' },
];
