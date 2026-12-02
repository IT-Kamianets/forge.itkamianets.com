import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, output, signal, viewChild } from '@angular/core';
import { TPipe } from '../../core/i18n.service';
import { Sheet } from '../../shared/sheet';

type Detector = { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> };

/** Browser barcode scanner (BarcodeDetector + camera). The phone uses the ML Kit scanner instead. */
@Component({
  selector: 'app-barcode-sheet',
  imports: [Sheet, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-sheet [title]="'cf.scan.title' | t" (closed)="closed.emit()">
      @if (state() === 'error') {
        <p class="muted">{{ 'cf.scan.error' | t }}</p>
      } @else {
        <div class="view">
          <video #video playsinline muted></video>
          <div class="frame"></div>
        </div>
        <p class="muted small" style="text-align: center">{{ 'cf.scan.hint' | t }}</p>
      }
    </app-sheet>
  `,
  styles: `
    .view {
      position: relative;
      border-radius: 16px;
      overflow: hidden;
      background: #000;
      aspect-ratio: 4 / 3;
    }
    video {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .frame {
      position: absolute;
      inset: 28% 12%;
      border: 2px solid rgba(255, 255, 255, 0.85);
      border-radius: 12px;
    }
  `,
})
export class BarcodeSheet {
  readonly scanned = output<string>();
  readonly closed = output<void>();
  protected readonly state = signal<'live' | 'error'>('live');
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private stream?: MediaStream;
  private alive = true;

  constructor() {
    afterNextRender(() => this.start());
    inject(DestroyRef).onDestroy(() => {
      this.alive = false;
      this.stream?.getTracks().forEach((t) => t.stop());
    });
  }

  private async start() {
    const Ctor = (globalThis as unknown as { BarcodeDetector?: new (o: object) => Detector }).BarcodeDetector;
    const video = this.video()?.nativeElement;
    if (!Ctor || !video) return this.state.set('error');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    } catch {
      return this.state.set('error');
    }
    if (!this.alive) return this.stream.getTracks().forEach((t) => t.stop());
    video.srcObject = this.stream;
    await video.play().catch(() => {});
    const detector = new Ctor({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
    const tick = async () => {
      if (!this.alive) return;
      const codes = await detector.detect(video).catch(() => []);
      if (codes[0]) this.scanned.emit(codes[0].rawValue);
      else requestAnimationFrame(tick);
    };
    tick();
  }
}
