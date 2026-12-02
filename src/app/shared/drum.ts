import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';

export const DRUM_ROW = 44;
export const DRUM_ROWS = 5;
let drumUid = 0;

/**
 * Vertical scroll-snap wheel (5 rows x 44 px, centre row bold).
 * Usage: `<app-drum [items]="labels" [(index)]="i" label="Hour" />`
 * Mouse wheel / touch / mouse drag / click a row / arrow keys, PageUp/Down, Home/End. `index` updates when the scroll settles.
 */
@Component({
  selector: 'app-drum',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="frame">
      <div
        #scroller
        class="scroller"
        role="listbox"
        tabindex="0"
        [attr.aria-label]="label() || null"
        [attr.aria-activedescendant]="uid + '-' + index()"
        aria-orientation="vertical"
        (scroll)="onScroll()"
        (scrollend)="settle()"
        (keydown)="onKey($event)"
        (pointerdown)="dragStart($event)"
        (pointermove)="dragMove($event)"
        (pointerup)="dragEnd($event)"
        (pointercancel)="dragEnd($event)"
      >
        @for (item of items(); track $index) {
          <div
            class="item"
            role="option"
            [id]="uid + '-' + $index"
            [class.cur]="$index === live()"
            [attr.aria-selected]="$index === index()"
            (click)="clickItem($index)"
          >
            {{ item }}
          </div>
        }
      </div>
      <div class="band" aria-hidden="true"></div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .frame {
      position: relative;
      height: 220px;
      border-radius: var(--radius-s);
      overflow: hidden;
    }
    .scroller {
      height: 100%;
      overflow-y: scroll;
      scroll-snap-type: y mandatory;
      scroll-padding-block: 88px;
      padding-block: 88px;
      scrollbar-width: none;
      overscroll-behavior: contain;
      touch-action: pan-y;
      outline: none;
      user-select: none;
      -webkit-user-select: none;
      cursor: grab;
    }
    .scroller::-webkit-scrollbar {
      display: none;
    }
    .scroller.dragging {
      scroll-snap-type: none;
      cursor: grabbing;
    }
    .item {
      height: 44px;
      display: flex;
      align-items: center;
      justify-content: center;
      scroll-snap-align: start;
      scroll-snap-stop: always;
      font-size: 20px;
      font-weight: 500;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      opacity: 0.25;
      transform: scale(0.7);
      transition: font-weight 0.1s;
    }
    .item.cur {
      font-weight: 750;
    }
    /* centre row: hairlines above and below + faint tint */
    .band {
      position: absolute;
      left: 0;
      right: 0;
      top: 88px;
      height: 44px;
      border-block: 1px solid var(--line);
      background: color-mix(in srgb, var(--ink) 4%, transparent);
      pointer-events: none;
    }
    .scroller:focus-visible + .band {
      border-color: var(--ink-3);
    }
    @media (prefers-reduced-motion: reduce) {
      .item {
        transition: none;
      }
    }
  `,
})
export class DrumPicker {
  readonly items = input.required<string[]>();
  /** Selected row (two-way). */
  readonly index = model(0);
  /** Accessible name of the wheel. */
  readonly label = input('');

  protected readonly uid = `drum${++drumUid}`;
  protected readonly live = signal(0);

  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private raf = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private lo = 0;
  private hi = -1;
  private ready = false;
  private readonly hasScrollEnd = 'onscrollend' in globalThis;
  private drag: { y: number; top: number; moved: boolean } | null = null;
  private suppressClick = false;

  constructor() {
    afterRenderEffect(() => {
      const n = this.items().length;
      const target = Math.max(0, Math.min(n - 1, this.index()));
      const el = this.scroller().nativeElement;
      const diff = Math.abs(el.scrollTop - target * DRUM_ROW);
      if (diff > 1) el.scrollTo({ top: target * DRUM_ROW, behavior: this.ready && diff < DRUM_ROW * 12 ? 'smooth' : 'auto' });
      this.ready = true;
      this.live.set(target);
      this.paint();
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.raf);
      clearTimeout(this.timer);
    });
  }

  protected onScroll() {
    if (!this.raf) {
      this.raf = requestAnimationFrame(() => {
        this.raf = 0;
        this.paint();
        this.live.set(this.nearest());
      });
    }
    // scrollend is the real "settled" signal; the debounce is only a fallback for older WebViews
    if (!this.hasScrollEnd) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.settle(), 140);
    }
  }

  protected settle() {
    clearTimeout(this.timer);
    if (this.drag?.moved) return;
    const i = this.nearest();
    if (i !== this.index()) this.index.set(i);
  }

  private nearest(): number {
    const n = this.items().length;
    return Math.max(0, Math.min(n - 1, Math.round(this.scroller().nativeElement.scrollTop / DRUM_ROW)));
  }

  /** Fade and shrink rows by their distance from the centre; only rows near the centre are touched. */
  private paint() {
    const el = this.scroller().nativeElement;
    const kids = el.children;
    const n = kids.length;
    const pos = el.scrollTop / DRUM_ROW;
    const lo = Math.max(0, Math.floor(pos) - 3);
    const hi = Math.min(n - 1, Math.ceil(pos) + 3);
    for (let i = Math.min(this.lo, lo); i <= Math.max(this.hi, hi); i++) {
      const k = kids[i] as HTMLElement | undefined;
      if (!k) continue;
      if (i < lo || i > hi) {
        k.style.opacity = '';
        k.style.transform = '';
        continue;
      }
      const d = Math.abs(i - pos);
      const opacity = d <= 1 ? 1 - 0.45 * d : d <= 2 ? 0.55 - 0.3 * (d - 1) : 0.25;
      const scale = d <= 1 ? 1 - 0.15 * d : d <= 2 ? 0.85 - 0.15 * (d - 1) : 0.7;
      k.style.opacity = String(opacity);
      k.style.transform = `scale(${scale})`;
    }
    this.lo = lo;
    this.hi = hi;
  }

  protected onKey(e: KeyboardEvent) {
    const n = this.items().length;
    let i = this.index();
    switch (e.key) {
      case 'ArrowUp':
        i -= 1;
        break;
      case 'ArrowDown':
        i += 1;
        break;
      case 'PageUp':
        i -= 3;
        break;
      case 'PageDown':
        i += 3;
        break;
      case 'Home':
        i = 0;
        break;
      case 'End':
        i = n - 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    this.index.set(Math.max(0, Math.min(n - 1, i)));
  }

  protected clickItem(i: number) {
    if (this.suppressClick) return;
    if (i !== this.index()) this.index.set(i);
  }

  // mouse drag (touch scrolls natively)
  protected dragStart(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    this.drag = { y: e.clientY, top: this.scroller().nativeElement.scrollTop, moved: false };
  }

  protected dragMove(e: PointerEvent) {
    const d = this.drag;
    if (!d) return;
    const el = this.scroller().nativeElement;
    if (!d.moved) {
      if (Math.abs(e.clientY - d.y) < 4) return;
      d.moved = true;
      el.classList.add('dragging');
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
    }
    el.scrollTop = d.top - (e.clientY - d.y);
  }

  protected dragEnd(e: PointerEvent) {
    const d = this.drag;
    this.drag = null;
    if (!d?.moved) return;
    const el = this.scroller().nativeElement;
    el.classList.remove('dragging');
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    this.suppressClick = true;
    setTimeout(() => (this.suppressClick = false));
    const i = this.nearest();
    el.scrollTo({ top: i * DRUM_ROW, behavior: 'smooth' });
    this.index.set(i);
  }
}
