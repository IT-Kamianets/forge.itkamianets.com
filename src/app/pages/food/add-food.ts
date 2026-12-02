import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, input, output, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18n, TPipe } from '../../core/i18n.service';
import { Bar } from '../../shared/bar';
import { DateTimeSheet } from '../../shared/date-time-sheet';
import { Icon } from '../../shared/icon';
import { Sheet } from '../../shared/sheet';
import { TimeSheet } from '../../shared/time-sheet';
import { Configurator } from './plate/configurator';
import { DescribeTab } from './plate/describe-tab';
import { FavoriteSheet } from './plate/favorite-sheet';
import { LibraryTab } from './plate/library-tab';
import { PlateStore, Tab } from './plate/plate-store';
import { PlateView } from './plate/plate-view';
import { QuickTab } from './plate/quick-tab';
import { ScanTab } from './plate/scan-tab';
import { SearchTab } from './plate/search-tab';

/**
 * Add to plate: a full-screen overlay with a top bar (close, date and hour, day kcal, plate), tabs (search, describe, scan,
 * quick add, library), a plate view and a configurator for one food. Also edits a diary entry (`edit`).
 */
@Component({
  selector: 'app-add-food',
  imports: [
    TPipe, Icon, Bar, Sheet, FormsModule, DateTimeSheet, TimeSheet, Configurator, PlateView, FavoriteSheet,
    SearchTab, DescribeTab, ScanTab, QuickTab, LibraryTab,
  ],
  providers: [PlateStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './add-food.html',
  styleUrl: './add-food.scss',
  host: { '(document:keydown.escape)': 'onEscape($event)' },
})
export class AddFoodSheet implements OnInit {
  protected readonly store = inject(PlateStore);
  protected readonly i18n = inject(I18n);

  /** Day, hour and optional meal slot to log to (default: today, the current hour). */
  readonly date = input<string | null | undefined>();
  readonly hour = input<number | null | undefined>();
  readonly meal = input<string | null | undefined>();
  /** Where it opens: search (default), describe, scan, quick, library, recipes, favorites or plate. */
  readonly start = input<string | null | undefined>('search');
  /** Id of a diary entry (of `date`) to edit; opens its configurator. */
  readonly edit = input<string | null | undefined>();
  readonly closed = output<void>();
  /** The day that was logged to and the ids of the entries added (empty after editing or removing one), just before `closed`. */
  readonly logged = output<{ date: string; ids: string[] }>();

  protected readonly tabs: { id: Tab; icon: string; label: string }[] = [
    { id: 'search', icon: 'search', label: 'add.tab.search' },
    { id: 'describe', icon: 'lines', label: 'plate.tab.describe' },
    { id: 'scan', icon: 'scan', label: 'add.tab.scan' },
    { id: 'quick', icon: 'bolt', label: 'add.tab.quick' },
    { id: 'library', icon: 'book', label: 'add.tab.library' },
  ];

  protected readonly dayAfter = computed(() => this.store.dayEaten().kcal + this.store.plateTotals().kcal);
  protected readonly emojis = computed(() => this.store.plate().map((p) => (p.food ? this.store.emoji(p.food) : '⚡')));
  /** Quick entries have nothing but the quick form. */
  protected readonly quickEdit = computed(() => !!this.store.entry()?.quick);
  protected readonly showBar = computed(() => {
    const t = this.store.tab();
    if (t === 'quick') return false;
    return t === 'search' || t === 'library' || this.store.plate().length > 0;
  });
  protected readonly hasField = computed(() => this.store.tab() === 'search' || this.store.tab() === 'library');

  constructor() {
    const store = this.store;
    store.host = { close: () => this.closed.emit(), logged: (date, ids) => this.logged.emit({ date, ids }) };
    effect(() => store.date.set(this.date() || store.data.today));
    effect(() => store.hour.set(this.hour() ?? new Date().getHours()));
    effect(() => store.mealId.set(this.meal() || null));
    effect(() => {
      const s = this.start();
      untracked(() => this.applyStart(s ?? 'search'));
    });
    effect(() => {
      const id = this.edit();
      store.date();
      untracked(() => this.openEdit(id));
    });
  }

  ngOnInit() {
    this.store.consumeStage();
  }

  private applyStart(s: string) {
    const st = this.store;
    st.view.set(s === 'plate' ? 'plate' : 'add');
    switch (s) {
      case 'describe':
      case 'scan':
      case 'quick':
      case 'library':
        st.tab.set(s);
        break;
      case 'recipes':
      case 'favorites':
        st.tab.set('library');
        st.libSeg.set(s);
        break;
      default:
        st.tab.set('search');
    }
    if (s === 'library') st.libSeg.set('foods');
  }

  private openEdit(id: string | null | undefined) {
    const st = this.store;
    st.editId.set(id ?? null);
    if (!id) return;
    const e = st.data.day(st.date()).entries.find((x) => x.id === id);
    const food = st.data.food(e?.foodId);
    if (!e || (e.foodId && !food)) return void queueMicrotask(() => this.closed.emit());
    st.view.set('add');
    if (e.quick) st.tab.set('quick');
    else st.draft.set({ mode: 'entry', food: food!, amount: { grams: e.grams, unit: e.unit }, time: st.data.entryTime(e) });
  }

  protected toggleView() {
    this.store.view.update((v) => (v === 'add' ? 'plate' : 'add'));
  }

  protected setTab(t: Tab) {
    this.store.tab.set(t);
    this.store.view.set('add');
  }

  protected onEscape(ev: Event) {
    const st = this.store;
    const t = ev.target as HTMLElement | null;
    if (ev.defaultPrevented) return;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return void t.blur();
    ev.preventDefault();
    if (st.padOpen() && st.draft() && !st.favSheet() && !st.replaceSheet() && !st.dateSheet() && !st.timeSheet() && !st.confirmClose()) {
      st.padOpen.set(false); // back hides the numpad first, then closes the configurator
      return;
    }
    if (st.favSheet()) st.favSheet.set(null);
    else if (st.replaceSheet()) st.replaceSheet.set(null);
    else if (st.dateSheet()) st.dateSheet.set(false);
    else if (st.timeSheet()) st.timeSheet.set(false);
    else if (st.confirmClose()) st.confirmClose.set(false);
    else if (st.draft()) {
      if (st.draft()!.mode === 'entry') st.requestClose();
      else st.draft.set(null);
    } else if (st.view() === 'plate') {
      if (st.plateEditKey()) st.plateEditKey.set(null);
      else st.view.set('add');
    } else st.requestClose();
  }

  protected pickDate(v: { date: string; hour: number; mealId?: string }) {
    this.store.date.set(v.date);
    this.store.hour.set(v.hour);
    if (v.mealId) this.store.mealId.set(v.mealId);
    this.store.dateSheet.set(false);
  }

  protected logAt(v: { date: string; hour: number; mealId?: string }) {
    this.store.dateSheet.set(false);
    this.store.date.set(v.date);
    this.store.hour.set(v.hour);
    if (v.mealId) this.store.mealId.set(v.mealId);
    this.store.logPlate(v.date, v.hour, v.mealId ?? (this.store.activeMealId() ?? undefined));
  }

  protected pickTime(time: string) {
    this.store.draft.update((d) => (d ? { ...d, time } : d));
    this.store.timeSheet.set(false);
  }

  protected canLogHere(): boolean {
    const d = this.store.draft();
    return this.store.plate().length > 0 || (d?.mode === 'new' && d.amount.grams > 0);
  }
}
