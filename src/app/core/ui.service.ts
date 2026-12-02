import { Injectable, signal } from '@angular/core';

/** A food handed to the add-food sheet by another screen ("Create & add", favourites, …). */
export interface StagedFood {
  foodId: string;
  grams: number;
  unit?: { amount: number; label: { en: string; uk: string } };
}

/** App-wide UI state that is not user data. */
@Injectable({ providedIn: 'root' })
export class UiService {
  /** The "+" quick-actions sheet. */
  readonly quickOpen = signal(false);
  /** Diary is in selection / copy / move mode (the floating search bar hides). */
  readonly diaryBusy = signal(false);
  /** Foods waiting to be put on the plate the next time the add-food sheet opens. */
  readonly stage = signal<StagedFood[]>([]);
}
