import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, model, output, signal } from '@angular/core';
import { I18n, TPipe } from '../core/i18n.service';

export type NumpadMode = 'standard' | 'reverse';
export type NumpadMacro = 'kcal' | 'protein' | 'fat' | 'carbs';
export interface NumpadUnit {
  id: string;
  label: string;
}

const MACROS: NumpadMacro[] = ['kcal', 'protein', 'fat', 'carbs'];
const MAX_LEN = 9;
/** Unit chips shown before "+N" (the unit in use is always shown). */
const CHIPS = 4;

/**
 * On-screen number keyboard for amounts. Purely an input device: the parent turns `value` into amounts.
 * Layout: a display (typed value + unit, a note, hide), a labelled switch Amount | By kcal/macros (`reverse`), unit chips,
 * digits 3 × 4 and two tall action buttons on the right (`secondaryLabel` above `primaryLabel`).
 * `<app-numpad [(value)]="text" [(unit)]="unit" [(mode)]="mode" [(macro)]="macro" [units]="[{id:'g',label:'g'},{id:'srv',label:'serving'}]"
 *   primaryLabel="Log now" secondaryLabel="Add to plate" (primary)="log()" (secondary)="add()" (hide)="…" />`
 * `value` is stored with "." as decimal separator (parseFloat-safe) and shown with the locale separator (comma in uk).
 * Changing mode or macro clears the value; changing the unit keeps it. Digits/","/"."/Backspace/Enter/Escape also work on a physical keyboard.
 * Holding ⌫ clears the number.
 */
@Component({
  selector: 'app-numpad',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <div class="pad">
      <div class="display">
        <div class="read" role="status" [attr.aria-label]="'pad.amount' | t">
          <span class="val" [class.empty]="!value()">{{ shown() }}</span>
          <span class="u">{{ unitText() }}</span>
        </div>
        <span class="note">{{ note() }}</span>
        <button class="hide" (click)="hide.emit()" [attr.aria-label]="'plate.pad.hide' | t">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>
      </div>

      @if (reverse()) {
        <div class="seg modeseg" role="group">
          <button [class.on]="mode() === 'standard'" [attr.aria-pressed]="mode() === 'standard'" (click)="setMode('standard')">{{ 'plate.pad.amount' | t }}</button>
          <button [class.on]="mode() === 'reverse'" [attr.aria-pressed]="mode() === 'reverse'" (click)="setMode('reverse')">{{ 'plate.pad.byMacro' | t }}</button>
        </div>
      }

      @if (hint()) {
        <p class="hintline">{{ hint() }}</p>
      }

      <div class="chips">
        @if (mode() === 'standard') {
          @for (u of shownUnits(); track u.id) {
            <button class="chip" [class.on]="u.id === unit()" (click)="setUnit(u.id)">{{ u.label }}</button>
          }
          @if (hiddenCount() > 0) {
            <button class="chip ghost" (click)="allUnits.set(true)" [attr.aria-label]="'plate.pad.more' | t">+{{ hiddenCount() }}</button>
          }
        } @else {
          @for (m of macros; track m) {
            <button class="chip" [class.on]="m === macro()" (click)="setMacro(m)">{{ 'pad.' + m | t }}</button>
          }
          @if (units().length > 1) {
            <button class="chip ghost" (click)="nextUnit()" [attr.aria-label]="'plate.pad.unit' | t">→ {{ unitLabel() }}</button>
          }
        }
      </div>

      <div class="keys">
        <div class="digits">
        @for (k of digits; track k) {
          <button class="key" (click)="press(k)">{{ k }}</button>
        }
        <button class="key" (click)="press('.')">{{ sep() }}</button>
        <button class="key" (click)="press('0')">0</button>
        <button
          class="key fn"
          [attr.aria-label]="'pad.del' | t"
          (pointerdown)="delDown($event)"
          (pointerup)="delUp()"
          (pointerleave)="delUp()"
          (pointercancel)="delUp()"
          (click)="$event.detail === 0 && backspace()"
        >
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zM17 9l-6 6M11 9l6 6" /></svg>
        </button>
        </div>

        @if (secondaryLabel()) {
          <button class="key act side" (click)="secondary.emit()">{{ secondaryLabel() }}</button>
        } @else if (units().length > 1) {
          <button class="key fn act side" (click)="nextUnit()" [attr.aria-label]="'plate.pad.unit' | t">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" /></svg>
            <span class="ul">{{ unitLabel() }}</span>
          </button>
        }
        <button class="key act primary" (click)="primary.emit()">{{ primaryLabel() }}</button>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      user-select: none;
      -webkit-user-select: none;
      touch-action: manipulation;
    }
    .pad {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
    }
    .display {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: 46px;
    }
    .read {
      display: flex;
      align-items: baseline;
      gap: 6px;
      min-width: 0;
      flex: none;
      max-width: 58%;
    }
    .val {
      font-family: var(--display);
      font-stretch: 112%;
      font-size: 34px;
      font-weight: 800;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
      line-height: 1.1;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .val.empty {
      color: var(--ink-3);
      opacity: 0.55;
    }
    .u {
      font-size: 16px;
      font-weight: 600;
      color: var(--ink-3);
      white-space: nowrap;
    }
    .note {
      flex: 1;
      min-width: 0;
      text-align: right;
      font-size: 12.5px;
      line-height: 1.25;
      color: var(--ink-3);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .hide {
      flex: none;
      width: 44px;
      height: 44px;
      margin-right: -8px;
      border: 0;
      background: none;
      color: var(--ink-2);
      display: grid;
      place-items: center;
      padding: 0;
    }
    .hintline {
      margin: 0;
      font-size: 12.5px;
      line-height: 1.3;
      color: var(--ink-3);
    }
    .modeseg {
      padding: 3px;
    }
    .modeseg button {
      min-height: 34px;
      padding: 6px 8px;
      font-size: 13px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .chips {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .chips .chip {
      max-width: 100%;
      min-height: 36px;
      padding: 6px 12px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .chip.ghost {
      border-style: dashed;
    }
    .keys {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(0, 1.3fr);
      grid-template-rows: repeat(4, 48px);
      gap: 8px;
    }
    .digits {
      grid-column: 1 / 4;
      grid-row: 1 / 5;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      grid-template-rows: repeat(4, 48px);
      gap: 8px;
    }
    .key {
      min-width: 0;
      border: 0;
      border-radius: 14px;
      background: var(--surface);
      box-shadow: var(--shadow);
      color: var(--ink);
      font-family: var(--display);
      font-stretch: 112%;
      font-size: 23px;
      font-weight: 700;
      padding: 0 4px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .key:active {
      transform: scale(0.96);
      background: var(--surface-2);
    }
    .key.fn {
      background: var(--surface-2);
      box-shadow: none;
      color: var(--ink-2);
      display: grid;
      place-items: center;
    }
    .key.fn:active {
      background: var(--track);
    }
    /* the two action buttons: tall, on the right */
    .key.act {
      grid-column: 4;
      font-family: inherit;
      font-stretch: normal;
      font-size: 13.5px;
      font-weight: 700;
      line-height: 1.2;
      white-space: normal;
      padding: 0 4px;
      overflow: hidden;
      text-overflow: clip;
      hyphens: manual;
    }
    .key.side {
      grid-row: 1 / 3;
      background: var(--surface-2);
      box-shadow: none;
      color: var(--ink);
    }
    .key.fn.side {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      font-size: 13px;
    }
    .key .ul {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .key.primary {
      grid-row: 3 / 5;
      background: var(--accent);
      color: var(--on-accent);
      box-shadow: none;
    }
  `,
})
export class Numpad {
  private readonly i18n = inject(I18n);

  /** Typed text with "." as decimal separator. */
  readonly value = model('');
  readonly unit = model('g');
  readonly mode = model<NumpadMode>('standard');
  readonly macro = model<NumpadMacro>('kcal');
  readonly units = input<NumpadUnit[]>([{ id: 'g', label: 'g' }]);
  readonly primaryLabel = input('OK');
  readonly secondaryLabel = input('');
  /** Small text on the display, right of the number ("= 2 × large (100 g)", a hint). */
  readonly note = input('');
  /** A line under the switch (explains the "By kcal / macros" mode while nothing is typed). */
  readonly hint = input('');
  /** Offer the "By kcal / macros" switch. */
  readonly reverse = input(true);
  /** Listen to the physical keyboard (ignored while a text field has focus). */
  readonly keyboard = input(true);

  readonly primary = output<void>();
  readonly secondary = output<void>();
  readonly hide = output<void>();

  protected readonly digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  protected readonly macros = MACROS;
  protected readonly allUnits = signal(false);

  protected readonly sep = computed(() => (this.i18n.lang() === 'uk' ? ',' : '.'));
  protected readonly shown = computed(() => (this.value() ? this.value().replace('.', this.sep()) : '0'));
  protected readonly unitLabel = computed(() => this.units().find((u) => u.id === this.unit())?.label ?? this.unit());
  protected readonly unitText = computed(() => (this.mode() === 'standard' ? this.unitLabel() : this.i18n.t('pad.' + this.macro())));

  /** The first few units; the one in use is always among them. */
  protected readonly shownUnits = computed(() => {
    const list = this.units();
    if (this.allUnits() || list.length <= CHIPS) return list;
    const head = list.slice(0, CHIPS);
    const cur = list.find((u) => u.id === this.unit());
    return cur && !head.includes(cur) ? [...head.slice(0, CHIPS - 1), cur] : head;
  });
  protected readonly hiddenCount = computed(() => this.units().length - this.shownUnits().length);

  private delTimer: ReturnType<typeof setTimeout> | undefined;
  private delRepeat: ReturnType<typeof setInterval> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.delUp());
  }

  protected press(k: string) {
    this.tick();
    const v = this.value();
    if (k === '.') {
      if (v.includes('.') || v.length >= MAX_LEN) return;
      this.value.set(v === '' ? '0.' : v + '.');
      return;
    }
    if (v.length >= MAX_LEN) return;
    this.value.set(v === '0' ? k : v + k);
  }

  protected backspace() {
    this.tick();
    this.value.set(this.value().slice(0, -1));
  }

  protected setMode(m: NumpadMode) {
    if (m === this.mode()) return;
    this.tick();
    this.mode.set(m);
    this.value.set('');
  }

  protected setUnit(id: string) {
    this.tick();
    this.unit.set(id);
  }

  protected setMacro(m: NumpadMacro) {
    this.tick();
    if (m !== this.macro()) this.value.set('');
    this.macro.set(m);
  }

  /** Next unit (works in both modes). */
  protected nextUnit() {
    this.tick();
    const list = this.units();
    if (list.length < 2) return;
    const i = list.findIndex((u) => u.id === this.unit());
    this.unit.set(list[(i + 1) % list.length].id);
  }

  // hold DEL: after a moment it keeps deleting
  protected delDown(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.delUp();
    this.backspace();
    this.delTimer = setTimeout(() => {
      this.delRepeat = setInterval(() => {
        if (!this.value()) return this.delUp();
        this.value.set(this.value().slice(0, -1));
      }, 70);
    }, 400);
  }

  protected delUp() {
    clearTimeout(this.delTimer);
    clearInterval(this.delRepeat);
  }

  protected onKey(e: KeyboardEvent) {
    if (!this.keyboard() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const onButton = !!t && t.tagName === 'BUTTON';
    if (/^[0-9]$/.test(e.key)) this.press(e.key);
    else if (e.key === ',' || e.key === '.') this.press('.');
    else if (e.key === 'Backspace') this.backspace();
    else if (e.key === 'Enter' && !onButton) this.primary.emit();
    else if (e.key === 'Escape') this.hide.emit();
    else return;
    e.preventDefault();
  }

  private tick() {
    navigator.vibrate?.(5);
  }
}
