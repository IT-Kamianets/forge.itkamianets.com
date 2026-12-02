import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, OnInit, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18n, TPipe } from '../../../core/i18n.service';
import { isNative, scanNative } from '../../../core/native';
import { OffService } from '../../../core/off.service';
import { Icon } from '../../../shared/icon';
import { PlateStore } from './plate-store';

type BarcodeDetectorCtor = new (o: object) => { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> };

/** Barcode: phone camera (ML Kit), browser camera (BarcodeDetector) or a typed code; Open Food Facts lookup. */
@Component({
  selector: 'app-scan-tab',
  imports: [TPipe, Icon, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (state() === 'camera') {
      <div class="viewfinder"><video #video playsinline muted></video><div class="frame"></div></div>
    } @else if (state() === 'looking') {
      <p class="muted center">{{ 'add.scanLooking' | t: { code: code } }}</p>
    } @else if (state() === 'notfound') {
      <p class="center">{{ 'add.scanNotFound' | t: { code: code } }}</p>
      <button class="btn primary block" (click)="createFromCode()"><app-icon name="plus" [size]="17" />{{ 'plate.createFood' | t }}</button>
    } @else if (state() === 'error') {
      <p class="center">{{ 'add.scanError' | t }}</p>
    } @else if (native || canDetect) {
      <button class="btn block" (click)="start()"><app-icon name="scan" [size]="18" />{{ 'add.scan' | t }}</button>
    }
    <div class="row" style="gap:8px;margin-top:12px">
      <input class="input num" inputmode="numeric" [placeholder]="'add.barcode' | t" [(ngModel)]="code" (keyup.enter)="lookup(code)" />
      <button class="btn" (click)="lookup(code)">{{ 'add.find' | t }}</button>
    </div>
    @if (!native && !canDetect && state() === 'idle') {
      <p class="muted small">{{ 'add.scanTypeHint' | t }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .center {
      text-align: center;
    }
    .viewfinder {
      position: relative;
      height: 240px;
      border-radius: 16px;
      overflow: hidden;
      background: #15171c;
    }
    video {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .frame {
      position: absolute;
      inset: 30% 12%;
      border: 2px solid rgba(255, 255, 255, 0.85);
      border-radius: 12px;
    }
  `,
})
export class ScanTab implements OnInit, OnDestroy {
  private readonly store = inject(PlateStore);
  private readonly off = inject(OffService);
  protected readonly i18n = inject(I18n);

  protected readonly state = signal<'idle' | 'camera' | 'looking' | 'notfound' | 'error'>('idle');
  protected code = '';
  protected readonly native = isNative();
  protected readonly canDetect = typeof (globalThis as { BarcodeDetector?: unknown }).BarcodeDetector !== 'undefined';
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private stream?: MediaStream;

  ngOnInit() {
    this.start();
  }

  ngOnDestroy() {
    this.stopCamera();
  }

  protected async start() {
    this.state.set('idle');
    this.code = '';
    if (this.native) {
      try {
        const c = await scanNative();
        if (c) await this.lookup(c);
      } catch {
        this.state.set('error');
      }
    } else if (this.canDetect) {
      await this.startCamera();
    }
  }

  private async startCamera() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      this.state.set('camera');
      setTimeout(() => this.detectLoop(), 50);
    } catch {
      this.state.set('error');
    }
  }

  private async detectLoop() {
    const video = this.video()?.nativeElement;
    if (!video || !this.stream) return;
    video.srcObject = this.stream;
    await video.play().catch(() => {});
    const Detector = (globalThis as unknown as { BarcodeDetector: BarcodeDetectorCtor }).BarcodeDetector;
    const detector = new Detector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
    const tick = async () => {
      if (this.state() !== 'camera') return;
      const codes = await detector.detect(video).catch(() => []);
      if (codes[0]) {
        this.stopCamera();
        this.lookup(codes[0].rawValue);
      } else requestAnimationFrame(tick);
    };
    tick();
  }

  private stopCamera() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    if (this.state() === 'camera') this.state.set('idle');
  }

  protected async lookup(raw: string) {
    const code = raw.trim();
    if (!code) return;
    this.code = code;
    this.stopCamera();
    this.state.set('looking');
    const own = this.store.data.foodsDb.userFoods().find((f) => f.barcode === code);
    if (own) return this.found(own);
    try {
      const f = await this.off.byBarcode(code);
      if (f) this.found(f);
      else this.state.set('notfound');
    } catch {
      this.state.set('error');
    }
  }

  private found(f: Parameters<PlateStore['openFood']>[0]) {
    this.state.set('idle');
    this.store.openFood(f);
  }

  protected createFromCode() {
    this.store.go(['/food/new'], { barcode: this.code });
  }
}
