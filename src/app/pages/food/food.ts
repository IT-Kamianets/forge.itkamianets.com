import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DataService, addDays, defaultMeals, resolveMealId, uid } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n.service';
import { DiaryLayout, LogEntry, Macros, MealSlot, TimelineSettings } from '../../core/models';
import { UiService } from '../../core/ui.service';
import { Bar } from '../../shared/bar';
import { CalendarJump } from '../../shared/calendar-jump';
import { MultiDateCalendar } from '../../shared/calendar-multi';
import { DateTimeSheet } from '../../shared/date-time-sheet';
import { Icon } from '../../shared/icon';
import { Sheet } from '../../shared/sheet';
import { TimeSheet } from '../../shared/time-sheet';
import { AddFoodSheet } from './add-food';
import { ViewItems, entryEmoji } from './view-items';

type Mode = 'standard' | 'selection' | 'copy' | 'move';
type HoursMode = 'all' | 'range' | 'specific';

interface EntryRow {
  e: LogEntry;
  m: Macros;
  name: string;
  emoji: string;
  time: string;
  /** The row's own clock time, only when it is not just the hour header ("08:00"). */
  showTime: string;
  amount: string;
}

interface HourBlock {
  hour: number;
  entries: EntryRow[];
  total: Macros;
  /** The current hour of today. */
  now: boolean;
}

interface MealBlock {
  meal: MealSlot;
  name: string;
  entries: EntryRow[];
  total: Macros;
}

/** Swipe distance (px) past which a card stays open, the width it opens to, and the furthest it can be pulled. */
const PIN_AT = 40;
const REVEAL = 80;
const MAX_PULL = 100;
const LONG_PRESS_MS = 450;
const MOVE_SLOP = 8;
const LETTER = { protein: 'macro.p', fat: 'macro.f', carbs: 'macro.c' } as const;

@Component({
  selector: 'app-food',
  imports: [TPipe, Icon, Bar, Sheet, FormsModule, NgTemplateOutlet, AddFoodSheet, ViewItems, CalendarJump, MultiDateCalendar, DateTimeSheet, TimeSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './food.html',
  styleUrl: './food.scss',
  host: { '(document:keydown.escape)': 'onEscape($event)' },
})
export class FoodPage {
  protected readonly data = inject(DataService);
  protected readonly i18n = inject(I18n);
  private readonly ui = inject(UiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly macros = ['protein', 'fat', 'carbs'] as const;
  protected readonly hours = Array.from({ length: 24 }, (_, h) => h);
  protected readonly nowHour = this.data.nowHour;

  /** The day being shown. */
  protected readonly date = signal(this.data.today);

  /** Query params: the add sheet (`add`, `date`, `hour`, `meal`, `edit`), open the diary on a day (`date`), settings (`view`). */
  readonly add = input<string>();
  readonly dateParam = input<string | undefined>(undefined, { alias: 'date' });
  readonly hourParam = input<string | undefined>(undefined, { alias: 'hour' });
  readonly mealParam = input<string | undefined>(undefined, { alias: 'meal' });
  readonly edit = input<string>();
  readonly view = input<string>();
  readonly t = input<string>();

  protected readonly addOpen = computed(() => !!this.add());
  protected readonly addStart = computed(() => this.add() || 'search');
  protected readonly addMeal = computed(() => this.mealParam() || null);
  protected readonly addHour = computed(() => {
    const h = Number(this.hourParam() ?? NaN);
    return Number.isInteger(h) && h >= 0 && h < 24 ? h : this.date() === this.data.today ? this.nowHour() : 12;
  });

  // dialogs, sheets and overlays
  protected readonly menuOpen = signal(false);
  protected readonly settingsOpen = signal(false);
  protected readonly noteOpen = signal(false);
  protected readonly clearOpen = signal(false);
  protected readonly hoursOpen = signal(false);
  protected readonly mealsOpen = signal(false);
  protected readonly newMealName = signal('');
  protected readonly jump = signal(false);
  protected readonly datesOpen = signal(false);
  protected readonly dateTimeOpen = signal(false);
  protected readonly timeOpen = signal(false);
  /** Copy / move targets sheet and the "more" sheet of the selection bar. */
  protected readonly targetsOpen = signal(false);
  protected readonly moreOpen = signal(false);
  protected readonly viewing = signal<LogEntry[] | null>(null);

  // draft of the "Visible hours" dialog
  protected readonly draftMode = signal<HoursMode>('all');
  protected readonly draftStart = signal(0);
  protected readonly draftEnd = signal(23);
  protected readonly draftHours = signal<ReadonlySet<number>>(new Set());

  // selection
  protected readonly mode = signal<Mode>('standard');
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  /** The day the selected entries belong to (the shown day can change in COPY / MOVE mode). */
  private readonly source = signal(this.data.today);

  // card gestures
  protected readonly dragX = signal<{ id: string; x: number } | null>(null);
  protected readonly openId = signal<string | null>(null);
  private press?: { id: string; x: number; y: number; base: number; dragging: boolean; timer?: ReturnType<typeof setTimeout> };
  private suppressClick = false;

  /** Direction the shown day last moved (1 = later), for the slide-in; 0 = no animation. */
  protected readonly slideDir = signal(0);
  /** Live horizontal offset of the timeline while a day swipe is in progress. */
  protected readonly swipeDx = signal(0);

  protected readonly toast = signal<{ text: string; undo?: () => void } | null>(null);
  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      this.t();
      const d = this.dateParam();
      const v = this.view();
      untracked(() => {
        if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) this.date.set(d);
        if (v) this.settingsOpen.set(true);
      });
    });
    // past midnight the diary that showed today moves on to the new day
    let shownToday = this.data.today;
    effect(() => {
      const today = this.data.today;
      untracked(() => {
        if (this.date() === shownToday) this.date.set(today);
        shownToday = today;
      });
    });
    // the floating search pill gives way to the selection bar
    effect(() => this.ui.diaryBusy.set(this.mode() !== 'standard'));
    // nothing left to act on (e.g. everything was deleted): back to the plain diary
    effect(() => {
      if (this.mode() !== 'standard' && this.selectedEntries().length === 0) untracked(() => this.endSelect());
    });
    this.destroyRef.onDestroy(() => {
      this.ui.diaryBusy.set(false);
      clearTimeout(this.toastTimer);
      clearTimeout(this.press?.timer);
    });
  }

  // ---------- day ----------

  protected readonly title = computed(() => {
    const d = this.date();
    if (d === this.data.today) return this.i18n.t('food.today');
    if (d === addDays(this.data.today, -1)) return this.i18n.t('food.yesterday');
    if (d === addDays(this.data.today, 1)) return this.i18n.t('pick.tomorrow');
    return this.i18n.date(d, { weekday: 'short', day: 'numeric', month: 'short' });
  });

  /** Eaten kcal / that day's target (0 = nothing eaten, no ring). */
  protected readonly ratio = (iso: string): number => {
    const kcal = this.data.dayTotals(iso).kcal;
    const target = this.data.targets(iso).kcal;
    return kcal > 0 && target > 0 ? Math.min(1, kcal / target) : 0;
  };

  /** Whether the day has a non-empty note. */
  protected readonly hasNote = (iso: string): boolean => this.data.day(iso).note.trim().length > 0;

  protected readonly week = computed(() => {
    const d = this.date();
    const start = addDays(d, -((new Date(d + 'T12:00:00').getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => {
      const iso = addDays(start, i);
      return {
        iso,
        wd: this.i18n.date(iso, { weekday: 'short' }),
        day: +iso.slice(8),
        ratio: this.ratio(iso),
        note: this.hasNote(iso),
        future: iso > this.data.today,
        label: this.i18n.date(iso, { weekday: 'long', day: 'numeric', month: 'long' }),
      };
    });
  });

  protected readonly totals = computed(() => this.data.dayTotals(this.date()));
  protected readonly targets = computed(() => this.data.targets(this.date()));
  protected readonly entries = computed(() => this.data.day(this.date()).entries);
  protected readonly note = computed(() => this.data.day(this.date()).note);
  protected readonly prevDay = computed(() => addDays(this.date(), -1));

  /** Rows of the macro pager: eaten / target on page 1, what is left on page 2. */
  protected readonly cols = computed(() => {
    const t = this.totals();
    const g = this.targets();
    const col = (key: string, label: string, color: string, eaten: number, target: number) => ({
      key,
      label,
      color,
      eaten,
      target,
      left: Math.max(0, target - eaten),
    });
    return [
      col('kcal', this.i18n.t('unit.kcal'), 'var(--kcal)', t.kcal, g.kcal),
      ...this.macros.map((m) => col(m, this.i18n.t(LETTER[m]), `var(--${m})`, t[m], g[m])),
    ];
  });
  protected readonly page = signal(0);

  protected setDate(d: string) {
    // a selection belongs to its own day; copy / move modes travel between days on purpose
    if (this.mode() === 'selection' && d !== this.source()) this.endSelect();
    this.slideDir.set(d === this.date() ? 0 : d > this.date() ? 1 : -1);
    this.swipeDx.set(0);
    this.date.set(d);
    this.openId.set(null);
  }

  protected shift(days: number) {
    this.setDate(addDays(this.date(), days));
  }

  protected onPager(el: HTMLElement) {
    this.page.set(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  }

  protected pagerTo(el: HTMLElement, i: number) {
    el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  }

  // swipe anywhere on the summary card (also with a mouse, and over the bars) = the other page;
  // a finger on the numbers scrolls the pager natively, which cancels this
  protected pagerSwipe?: { x: number; y: number };

  protected pagerDown(ev: PointerEvent) {
    this.pagerSwipe = { x: ev.clientX, y: ev.clientY };
  }

  protected pagerUp(ev: PointerEvent, el: HTMLElement) {
    const s = this.pagerSwipe;
    this.pagerSwipe = undefined;
    if (!s) return;
    const dx = ev.clientX - s.x;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(ev.clientY - s.y)) return;
    this.pagerTo(el, Math.min(1, Math.max(0, this.page() + (dx < 0 ? 1 : -1))));
  }

  // swipe left/right on the timeline = next/previous day; the timeline follows the finger
  private swipe?: { x: number; y: number; live: boolean };

  protected swipeStart(ev: PointerEvent) {
    const onCard = (ev.target as HTMLElement).closest('.entry');
    this.swipe = onCard || this.mode() === 'selection' ? undefined : { x: ev.clientX, y: ev.clientY, live: false };
  }

  protected swipeMove(ev: PointerEvent) {
    const s = this.swipe;
    if (!s) return;
    const dx = ev.clientX - s.x;
    const dy = ev.clientY - s.y;
    if (!s.live) {
      if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      s.live = true;
    }
    this.swipeDx.set(Math.max(-120, Math.min(120, dx * 0.5)));
  }

  protected swipeEnd(ev: PointerEvent) {
    const s = this.swipe;
    this.swipe = undefined;
    this.swipeDx.set(0);
    if (!s) return;
    const dx = ev.clientX - s.x;
    const dy = ev.clientY - s.y;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 50) this.shift(dx < 0 ? 1 : -1);
  }

  protected swipeCancel() {
    this.swipe = undefined;
    this.swipeDx.set(0);
  }

  // ---------- timeline & meals ----------

  protected readonly isMeals = computed(() => this.data.timeline().layout === 'meals');
  protected readonly mealsList = computed(() => this.data.timeline().meals ?? defaultMeals());
  protected readonly enabledMealsCount = computed(() => this.mealsList().filter((m) => m.enabled).length);

  protected mealName(m: MealSlot): string {
    return typeof m.name === 'string' ? m.name : this.i18n.name(m.name);
  }

  protected readonly mealOptions = computed(() => {
    const list = this.mealsList();
    const active = list.filter((m) => m.enabled);
    return (active.length ? active : list).map((m) => ({ id: m.id, label: this.mealName(m), hour: m.hour }));
  });

  private rowOf(e: LogEntry, lang: 'en' | 'uk', hideClock?: string): EntryRow {
    const time = this.data.entryTime(e);
    return {
      e,
      m: this.data.entryMacros(e),
      name: this.data.entryName(e, lang),
      emoji: entryEmoji(this.data, e),
      time,
      showTime: hideClock && time === hideClock ? '' : time,
      amount: this.amountText(e),
    };
  }

  /** Hours the diary lists: the chosen set, plus every hour that has food. */
  private readonly visibleHours = computed(() => {
    const t = this.data.timeline();
    const mode = t.hoursMode ?? 'range';
    if (mode === 'specific') return new Set(t.specificHours ?? []);
    const lo = mode === 'range' ? Math.min(t.startHour, t.endHour) : 0;
    const hi = mode === 'range' ? Math.max(t.startHour, t.endHour) : 23;
    return new Set(this.hours.filter((h) => h >= lo && h <= hi));
  });

  protected readonly blocks = computed<HourBlock[]>(() => {
    const lang = this.i18n.lang();
    // pasting needs the empty hours too, so COPY / MOVE show every hour of the visible range
    const hideEmpty = !this.data.timeline().showEmpty && (this.mode() === 'standard' || this.mode() === 'selection');
    const entries = this.entries();
    const visible = this.visibleHours();
    const nowHour = this.date() === this.data.today ? this.data.nowHour() : null;
    return this.hours
      .filter((h) => visible.has(h) || entries.some((e) => e.hour === h))
      .map((hour) => {
        const rows = entries
          .filter((e) => e.hour === hour)
          .map((e) => this.rowOf(e, lang, this.hh(hour)))
          .sort((a, b) => a.time.localeCompare(b.time));
        const now = nowHour === hour;
        return { hour, entries: rows, total: this.data.sum(rows.map((r) => r.m)), now };
      })
      .filter((b) => !hideEmpty || b.entries.length > 0);
  });

  /** Meal blocks for Meals mode: enabled meals stay visible even when empty; disabled meals appear only if they have entries. */
  protected readonly mealBlocks = computed<MealBlock[]>(() => {
    const lang = this.i18n.lang();
    const meals = this.mealsList();
    const byMeal = new Map<string, EntryRow[]>();
    for (const e of this.entries()) {
      const id = resolveMealId(e, meals);
      const list = byMeal.get(id) ?? [];
      list.push(this.rowOf(e, lang));
      byMeal.set(id, list);
    }
    return meals
      .filter((m) => m.enabled || (byMeal.get(m.id)?.length ?? 0) > 0)
      .map((meal) => {
        const rows = (byMeal.get(meal.id) ?? []).sort((a, b) => a.time.localeCompare(b.time));
        return { meal, name: this.mealName(meal), entries: rows, total: this.data.sum(rows.map((r) => r.m)) };
      });
  });

  protected hh(h: number): string {
    return `${String(h).padStart(2, '0')}:00`;
  }

  private amountText(e: LogEntry): string {
    if (e.quick) return this.i18n.t('add.quick');
    const g = `${this.i18n.num(e.grams)} ${this.i18n.t('unit.g')}`;
    if (!e.unit) return g;
    return `${this.i18n.num(e.unit.amount, e.unit.amount % 1 ? 1 : 0)} × ${this.i18n.name(e.unit.label)} · ${g}`;
  }

  // ---------- add / edit (the add sheet is routed through query params) ----------

  protected openAdd(hour: number) {
    this.router.navigate(['/food'], { queryParams: { add: 'search', date: this.date(), hour, t: Date.now() } });
  }

  protected openAddMeal(m: MealSlot) {
    const hour = this.date() === this.data.today ? this.nowHour() : m.hour;
    this.router.navigate(['/food'], { queryParams: { add: 'search', date: this.date(), hour, meal: m.id, t: Date.now() } });
  }

  /** The hour a plain "add food" starts at: now on today, midday on other days. */
  protected defaultHour(): number {
    return this.date() === this.data.today ? this.nowHour() : 12;
  }

  /** The add sheet closed after logging: show that day and say what was added (with undo). */
  protected onLogged(ev: string | { date: string; ids?: string[] }) {
    const date = typeof ev === 'string' ? ev : ev.date;
    const ids = typeof ev === 'string' ? [] : (ev.ids ?? []);
    this.setDate(date);
    if (!ids.length) return;
    const set = new Set(ids);
    const rows = this.data.day(date).entries.filter((e) => set.has(e.id));
    if (!rows.length) return;
    const kcal = this.data.sum(rows.map((e) => this.data.entryMacros(e))).kcal;
    const cat = new Intl.PluralRules(this.i18n.locale()).select(rows.length);
    this.say(this.i18n.t('fl.added.' + cat, { n: rows.length, k: this.i18n.num(kcal) }), () => this.data.removeEntries(date, ids));
  }

  protected editEntry(e: LogEntry) {
    this.router.navigate(['/food'], { queryParams: { add: 'search', edit: e.id, date: this.date(), hour: e.hour, t: Date.now() } });
  }

  protected closeAdd() {
    this.router.navigate(['/food'], { replaceUrl: true });
  }

  // ---------- selection ----------

  private readonly sourceEntries = computed(() => this.data.day(this.source()).entries);
  protected readonly selectedEntries = computed(() => this.sourceEntries().filter((e) => this.selected().has(e.id)));
  protected readonly selCount = computed(() => this.selectedEntries().length);

  protected readonly isSourceDay = computed(() => this.date() === this.source());

  /** Selected entries are marked while their own day is on screen. */
  protected isPicked(id: string): boolean {
    return this.isSourceDay() && this.selected().has(id);
  }

  protected countText(n: number): string {
    return this.i18n.t('fl.foods.' + new Intl.PluralRules(this.i18n.locale()).select(n), { n });
  }

  protected toggle(id: string) {
    if (this.mode() === 'standard') {
      this.source.set(this.date());
      this.selected.set(new Set());
      this.mode.set('selection');
    }
    const next = new Set(this.selected());
    if (!next.delete(id)) next.add(id);
    this.selected.set(next);
    if (!next.size) this.endSelect();
  }

  /** None / some / all of a block's entries selected. */
  protected blockState(entries: EntryRow[]): 'none' | 'some' | 'all' {
    const n = entries.filter((r) => this.selected().has(r.e.id)).length;
    return n === 0 ? 'none' : n === entries.length ? 'all' : 'some';
  }

  protected hourState(b: HourBlock): 'none' | 'some' | 'all' {
    return this.blockState(b.entries);
  }

  protected mealState(b: MealBlock): 'none' | 'some' | 'all' {
    return this.blockState(b.entries);
  }

  /** Tap on an hour's time or meal name: select all of its foods (in selection mode: toggle them). */
  protected tapGroup(entries: EntryRow[]) {
    if (!entries.length) return;
    if (this.mode() === 'standard') {
      this.source.set(this.date());
      this.selected.set(new Set(entries.map((r) => r.e.id)));
      this.mode.set('selection');
    } else this.toggleGroup(entries);
  }

  protected toggleGroup(entries: EntryRow[]) {
    const all = this.blockState(entries) === 'all';
    const next = new Set(this.selected());
    for (const r of entries) {
      if (all) next.delete(r.e.id);
      else next.add(r.e.id);
    }
    this.selected.set(next);
    if (!next.size) this.endSelect();
  }

  protected tapHour(b: HourBlock) {
    this.tapGroup(b.entries);
  }

  protected toggleHour(b: HourBlock) {
    this.toggleGroup(b.entries);
  }

  protected selectAll() {
    this.source.set(this.date());
    this.selected.set(new Set(this.entries().map((e) => e.id)));
    this.mode.set('selection');
    this.menuOpen.set(false);
  }

  protected copyDay() {
    this.selectAll();
    this.mode.set('copy');
  }

  protected endSelect() {
    this.mode.set('standard');
    this.selected.set(new Set());
  }

  // ---------- card gestures: tap, long-press, swipe right to delete ----------

  protected offset(id: string): number {
    const d = this.dragX();
    return d?.id === id ? d.x : this.openId() === id ? REVEAL : 0;
  }

  protected cardDown(ev: PointerEvent, id: string) {
    if ((ev.target as HTMLElement).closest('.pencil, .del') || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    this.suppressClick = false;
    const mode = this.mode();
    const timer =
      mode === 'standard'
        ? setTimeout(() => {
            this.suppressClick = true;
            this.press = undefined;
            this.openId.set(null);
            this.toggle(id);
            navigator.vibrate?.(15);
          }, LONG_PRESS_MS)
        : undefined;
    this.press = { id, x: ev.clientX, y: ev.clientY, base: this.openId() === id ? REVEAL : 0, dragging: false, timer };
  }

  protected cardMove(ev: PointerEvent) {
    const p = this.press;
    if (!p) return;
    const dx = ev.clientX - p.x;
    const dy = ev.clientY - p.y;
    if (!p.dragging) {
      if (Math.abs(dx) < MOVE_SLOP && Math.abs(dy) < MOVE_SLOP) return;
      clearTimeout(p.timer);
      const mode = this.mode();
      const horizontal = Math.abs(dx) >= Math.abs(dy);
      // a card pulls right to reveal "delete"; any other sideways move there is a day swipe
      if (horizontal && mode !== 'selection' && (mode !== 'standard' || dx < 0) && this.openId() !== p.id) {
        this.swipe = { x: p.x, y: p.y, live: false };
        this.press = undefined;
        this.suppressClick = true;
        return;
      }
      if (mode !== 'standard' || !horizontal) {
        this.press = undefined;
        return;
      }
      p.dragging = true;
      if (this.openId() !== p.id) this.openId.set(null);
      (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
    }
    this.suppressClick = true;
    this.dragX.set({ id: p.id, x: Math.max(0, Math.min(MAX_PULL, p.base + dx)) });
  }

  protected cardUp() {
    const p = this.press;
    this.press = undefined;
    if (!p) return;
    clearTimeout(p.timer);
    const d = this.dragX();
    if (p.dragging && d) this.openId.set(d.x > PIN_AT ? p.id : null);
    this.dragX.set(null);
  }

  /** Tap opens the entry for editing; in selection mode it ticks it instead (long-press starts selecting). */
  protected tapCard(e: LogEntry) {
    if (this.suppressClick) return;
    if (this.openId() !== null) return this.openId.set(null);
    if (this.mode() === 'standard') this.editEntry(e);
    else if (this.mode() === 'selection') this.toggle(e.id);
  }

  // ---------- removing (with undo) ----------

  protected removeEntries(date: string, ids: string[]) {
    const gone = this.data.day(date).entries.filter((e) => ids.includes(e.id));
    if (!gone.length) return;
    this.data.removeEntries(date, ids);
    this.openId.set(null);
    const cat = new Intl.PluralRules(this.i18n.locale()).select(gone.length);
    this.say(this.i18n.t('fl.del.' + cat, { n: gone.length }), () => this.data.restoreEntries(date, gone));
  }

  protected deleteSelected() {
    const ids = this.selectedEntries().map((e) => e.id);
    const date = this.source();
    this.endSelect();
    this.removeEntries(date, ids);
  }

  protected clearDay() {
    this.clearOpen.set(false);
    const ids = this.entries().map((e) => e.id);
    const gone = [...this.entries()];
    const date = this.date();
    this.data.removeEntries(date, ids);
    this.say(this.i18n.t('fl.dayCleared'), () => this.data.restoreEntries(date, gone));
  }

  protected say(text: string, undo?: () => void) {
    clearTimeout(this.toastTimer);
    this.toast.set({ text, undo });
    this.toastTimer = setTimeout(() => this.toast.set(null), undo ? 6000 : 3000);
  }

  protected undo() {
    this.toast()?.undo?.();
    clearTimeout(this.toastTimer);
    this.toast.set(null);
  }

  // ---------- selection actions ----------

  protected viewSelected() {
    this.moreOpen.set(false);
    this.viewing.set(this.selectedEntries());
  }

  protected editSelected() {
    const e = this.selectedEntries()[0];
    if (!e) return;
    this.moreOpen.set(false);
    this.endSelect();
    this.editEntry(e);
  }

  protected createRecipe() {
    const ids = this.selectedEntries().map((e) => e.id);
    const date = this.source();
    this.moreOpen.set(false);
    this.endSelect();
    this.router.navigate(['/recipe/new'], { queryParams: { date, ids: ids.join(',') } });
  }

  protected timeInit(): string {
    const e = this.selectedEntries()[0];
    return e ? this.data.entryTime(e) : '12:00';
  }

  protected openTime() {
    this.moreOpen.set(false);
    this.timeOpen.set(true);
  }

  protected applyTime(time: string) {
    const hour = Number(time.slice(0, 2));
    const undo = this.snap([this.source()]);
    for (const e of this.selectedEntries()) this.data.updateEntry(this.source(), e.id, { hour, time });
    this.timeOpen.set(false);
    this.endSelect();
    this.say(this.i18n.t('fl.timeChanged'), undo);
  }

  /** Where a copy / move lands, in words: "today", "tomorrow", or the date. */
  private onDay(iso: string): string {
    if (iso === this.data.today) return this.i18n.t('fl.todayLc');
    if (iso === addDays(this.data.today, 1)) return this.i18n.t('fl.tomorrowLc');
    return this.i18n.date(iso, { day: 'numeric', month: 'short' });
  }

  /** Remembers how these days look now; the returned function puts them back (undo of a copy / move). */
  private snap(dates: string[]): () => void {
    const before = new Map(dates.map((d) => [d, [...this.data.day(d).entries]]));
    return () => {
      for (const [d, was] of before) {
        const ids = new Set(was.map((e) => e.id));
        const extra = this.data.day(d).entries.filter((e) => !ids.has(e.id)).map((e) => e.id);
        if (extra.length) this.data.removeEntries(d, extra);
        const have = new Set(this.data.day(d).entries.map((e) => e.id));
        const lost = was.filter((e) => !have.has(e.id));
        if (lost.length) this.data.restoreEntries(d, lost);
      }
    };
  }

  /** Copy (or move) entries of one day to another and say so, with undo. hour = null keeps each entry's own hour. */
  private transfer(from: string, ids: string[], to: string, hour: number | null, move: boolean, text: string, mealId?: string | null) {
    const undo = this.snap(move ? [from, to] : [to]);
    this.data.copyEntries(from, ids, to, hour, move, mealId);
    this.say(text, undo);
  }

  /** Copy / move the selection to one day. */
  private sendTo(to: string, hour: number | null, move: boolean, text: string, stay = false, mealId?: string | null) {
    this.transfer(this.source(), this.selectedEntries().map((e) => e.id), to, hour, move, text, mealId);
    if (!stay) this.endSelect();
  }

  private copyTo(to: string, hour: number | null, text: string, stay = false, mealId?: string | null) {
    this.sendTo(to, hour, false, text, stay, mealId);
  }

  private moveTo(to: string, hour: number | null, text: string, mealId?: string | null) {
    this.sendTo(to, hour, true, text, false, mealId);
  }

  // the copy / move targets sheet

  protected startCopy() {
    this.mode.set('copy');
    this.targetsOpen.set(true);
  }

  protected startMove() {
    this.mode.set('move');
    this.targetsOpen.set(true);
  }

  /** "Now" / "today" / "tomorrow" for the current mode (copy or move). */
  protected target(offset: number | 'now') {
    this.targetsOpen.set(false);
    const move = this.mode() === 'move';
    const to = addDays(this.data.today, offset === 'now' ? 0 : offset);
    const hour = offset === 'now' ? this.nowHour() : null;
    const where = offset === 'now' ? this.i18n.t('fl.nowLc') : this.onDay(to);
    if (move) this.moveTo(to, hour, this.i18n.t('fl.movedTo', { d: where }));
    else this.copyTo(to, hour, this.i18n.t('fl.copiedTo', { d: where }));
  }

  protected targetDates() {
    this.targetsOpen.set(false);
    this.datesOpen.set(true);
  }

  protected targetDateTime() {
    this.targetsOpen.set(false);
    this.dateTimeOpen.set(true);
  }

  protected targetMulti() {
    this.targetsOpen.set(false);
    this.pasteHere(true);
  }

  protected tomorrow(): string {
    return addDays(this.data.today, 1);
  }

  protected copyToDates(dates: string[]) {
    this.datesOpen.set(false);
    const ids = this.selectedEntries().map((e) => e.id);
    const undo = this.snap(dates);
    this.data.copyEntriesToDates(this.source(), ids, dates, null);
    const cat = new Intl.PluralRules(this.i18n.locale()).select(dates.length);
    this.say(this.i18n.t('fl.copiedDates.' + cat, { n: dates.length }), undo);
    this.endSelect();
  }

  protected copyToDateTime(p: { date: string; hour: number; mealId?: string }) {
    this.dateTimeOpen.set(false);
    if (this.mode() === 'move') this.moveTo(p.date, p.hour, this.i18n.t('fl.movedTo', { d: this.onDay(p.date) }), p.mealId);
    else this.copyTo(p.date, p.hour, this.i18n.t('fl.copiedTo', { d: this.onDay(p.date) }), false, p.mealId);
  }

  protected dateTimeClosed() {
    this.dateTimeOpen.set(false);
  }

  protected pasteHere(stay: boolean) {
    this.copyTo(this.date(), null, this.i18n.t('fl.pastedHere'), stay);
  }

  protected moveHere() {
    this.moveTo(this.date(), null, this.i18n.t('fl.movedTo', { d: this.onDay(this.date()) }));
  }

  /** The button next to an hour bubble in COPY / MOVE mode. */
  protected pasteAt(hour: number) {
    if (this.mode() === 'move') this.moveTo(this.date(), hour, this.i18n.t('fl.movedAt', { h: this.hh(hour) }));
    else this.copyTo(this.date(), hour, this.i18n.t('fl.pastedAt', { h: this.hh(hour) }));
  }

  /** Paste / move into a meal block in Meals mode. */
  protected pasteToMeal(m: MealSlot) {
    const hour = this.date() === this.data.today ? this.nowHour() : m.hour;
    const label = this.mealName(m);
    if (this.mode() === 'move') this.moveTo(this.date(), hour, this.i18n.t('fl.movedAt', { h: label }), m.id);
    else this.copyTo(this.date(), hour, this.i18n.t('fl.pastedAt', { h: label }), false, m.id);
  }

  // ---------- meal settings ----------

  protected setLayout(layout: DiaryLayout) {
    this.setTimeline({ layout });
  }

  protected openMeals() {
    this.menuOpen.set(false);
    this.settingsOpen.set(false);
    this.mealsOpen.set(true);
  }

  protected toggleMeal(id: string) {
    const list = this.mealsList();
    const cur = list.find((m) => m.id === id);
    if (!cur) return;
    if (cur.enabled && this.enabledMealsCount() <= 1) return; // keep at least one meal active
    this.setTimeline({ meals: list.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m)) });
  }

  protected moveMeal(i: number, dir: -1 | 1) {
    const j = i + dir;
    const list = [...this.mealsList()];
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    this.setTimeline({ meals: list });
  }

  protected addCustomMeal() {
    const name = this.newMealName().trim();
    if (!name) return;
    const next: MealSlot = { id: 'meal-' + uid(), name, hour: 12, enabled: true, custom: true };
    this.setTimeline({ meals: [...this.mealsList(), next] });
    this.newMealName.set('');
  }

  protected removeCustomMeal(id: string) {
    const list = this.mealsList();
    const target = list.find((m) => m.id === id);
    if (!target?.custom) return;
    const rest = list.filter((m) => m.id !== id);
    if (!rest.some((m) => m.enabled) && rest.length) rest[0] = { ...rest[0], enabled: true };
    this.setTimeline({ meals: rest });
  }


  // ---------- timeline actions and settings ----------

  protected copyPrevDay() {
    const prev = addDays(this.date(), -1);
    this.data.copyEntries(prev, this.data.day(prev).entries.map((e) => e.id), this.date(), null, false);
    this.menuOpen.set(false);
    this.say(this.i18n.t('fl.prevCopied'));
  }

  protected setTimeline(patch: Partial<TimelineSettings>) {
    this.data.timeline.update((t) => ({ ...t, ...patch }));
  }

  protected readonly hoursSummary = computed(() => {
    const t = this.data.timeline();
    const mode = t.hoursMode ?? 'range';
    if (mode === 'specific') return this.i18n.t('fl.hours.picked', { n: t.specificHours?.length ?? 0 });
    if (mode === 'all' || (t.startHour === 0 && t.endHour === 23)) return this.i18n.t('fl.hours.allSummary');
    return `${this.hh(Math.min(t.startHour, t.endHour))} – ${this.hh(Math.max(t.startHour, t.endHour))}`;
  });

  protected openHours() {
    const t = this.data.timeline();
    this.draftMode.set(t.hoursMode ?? 'range');
    this.draftStart.set(Math.min(t.startHour, t.endHour));
    this.draftEnd.set(Math.max(t.startHour, t.endHour));
    this.draftHours.set(new Set(t.specificHours ?? []));
    this.menuOpen.set(false);
    this.settingsOpen.set(false);
    this.hoursOpen.set(true);
  }

  protected setStart(v: number) {
    this.draftStart.set(v);
    if (v > this.draftEnd()) this.draftEnd.set(v);
  }

  protected setEnd(v: number) {
    this.draftEnd.set(v);
    if (v < this.draftStart()) this.draftStart.set(v);
  }

  protected toggleDraft(h: number) {
    const next = new Set(this.draftHours());
    if (!next.delete(h)) next.add(h);
    this.draftHours.set(next);
  }

  protected saveHours() {
    const mode = this.draftMode();
    if (mode === 'range') this.setTimeline({ hoursMode: 'range', startHour: this.draftStart(), endHour: this.draftEnd() });
    else if (mode === 'specific') this.setTimeline({ hoursMode: 'specific', specificHours: [...this.draftHours()].sort((a, b) => a - b) });
    else this.setTimeline({ hoursMode: 'all' });
    this.hoursOpen.set(false);
  }

  protected setNote(v: string) {
    this.data.setNote(this.date(), v);
  }

  protected showOverview() {
    this.viewing.set(this.entries());
  }

  // ---------- Escape / Android back ----------

  /** Closes what the diary itself shows (selection, copy bar, dialogs); sheets close themselves. */
  protected onEscape(ev: Event) {
    if (ev.defaultPrevented) return;
    const sheetOpen =
      this.menuOpen() ||
      this.settingsOpen() ||
      this.mealsOpen() ||
      this.noteOpen() ||
      this.targetsOpen() ||
      this.moreOpen() ||
      this.datesOpen() ||
      this.dateTimeOpen() ||
      this.timeOpen() ||
      this.jump() ||
      this.viewing() ||
      this.addOpen();
    if (sheetOpen) return;
    if (this.clearOpen()) this.clearOpen.set(false);
    else if (this.hoursOpen()) this.hoursOpen.set(false);
    else if (this.openId() !== null) this.openId.set(null);
    else if (this.mode() === 'copy' || this.mode() === 'move') this.mode.set('selection');
    else if (this.mode() === 'selection') this.endSelect();
    else return;
    ev.preventDefault();
  }
}
