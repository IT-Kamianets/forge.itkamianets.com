import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { Icon } from '../../../shared/icon';

const REVEAL = 120;
const TRIGGER = 80;

/**
 * A row that follows a horizontal swipe. Swipe right = `swipedRight` (quick add), swipe left = `swipedLeft` (hide / remove);
 * a direction only works when its label is set. Vertical scrolling is untouched.
 */
@Component({
  selector: 'app-swipe-row',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wrap">
      @if (rightLabel()) {
        <div class="bg start" [class.hot]="dx() >= TRIGGER"><app-icon [name]="rightIcon()" [size]="18" />{{ rightLabel() }}</div>
      }
      @if (leftLabel()) {
        <div class="bg end" [class.hot]="dx() <= -TRIGGER">{{ leftLabel() }}<app-icon [name]="leftIcon()" [size]="18" /></div>
      }
      <div
        class="fg"
        [class.anim]="!drag"
        [style.transform]="dx() ? 'translateX(' + dx() + 'px)' : null"
        (pointerdown)="down($event)"
        (pointermove)="move($event)"
        (pointerup)="up()"
        (pointercancel)="up()"
        (click)="click($event)"
      >
        <ng-content />
      </div>
    </div>
  `,
  styles: `
    .wrap {
      position: relative;
      overflow: hidden;
    }
    .bg {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 0 18px;
      font-size: 13px;
      font-weight: 650;
      color: var(--ink-2);
      background: var(--surface-2);
      opacity: 0.8;
    }
    .bg.end {
      justify-content: flex-end;
    }
    .bg.hot {
      background: var(--track);
      color: var(--ink);
      opacity: 1;
    }
    .fg {
      position: relative;
      background: var(--surface);
      touch-action: pan-y;
    }
    .fg.anim {
      transition: transform 0.18s ease-out;
    }
  `,
})
export class SwipeRow {
  readonly leftLabel = input('');
  readonly rightLabel = input('');
  readonly leftIcon = input('trash');
  readonly rightIcon = input('plus');
  readonly swipedLeft = output<void>();
  readonly swipedRight = output<void>();

  protected readonly TRIGGER = TRIGGER;
  protected readonly dx = signal(0);
  protected drag = false;
  private tracking = false;
  private moved = false;
  private sx = 0;
  private sy = 0;

  protected down(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.tracking = true;
    this.drag = false;
    this.moved = false;
    this.sx = e.clientX;
    this.sy = e.clientY;
  }

  protected move(e: PointerEvent) {
    if (!this.tracking) return;
    const dx = e.clientX - this.sx;
    const dy = e.clientY - this.sy;
    if (!this.drag) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return void (this.tracking = false);
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if ((dx > 0 && !this.rightLabel()) || (dx < 0 && !this.leftLabel())) return void (this.tracking = false);
      this.drag = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    this.dx.set(Math.max(-REVEAL, Math.min(REVEAL, dx)));
  }

  protected up() {
    if (!this.tracking) return;
    this.tracking = false;
    if (!this.drag) return;
    const dx = this.dx();
    this.drag = false;
    this.moved = true;
    setTimeout(() => (this.moved = false));
    this.dx.set(0);
    if (dx >= TRIGGER) this.swipedRight.emit();
    else if (dx <= -TRIGGER) this.swipedLeft.emit();
  }

  /** A swipe must not count as a tap. */
  protected click(e: Event) {
    if (this.moved) {
      e.stopPropagation();
      e.preventDefault();
    }
  }
}
