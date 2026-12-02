import { Capacitor } from '@capacitor/core';
import type { Router } from '@angular/router';

/** Save a text file: share sheet on the phone, normal download in a browser. */
export async function saveTextFile(name: string, text: string, mime = 'application/json') {
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const res = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, url: res.uri });
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Scan one barcode. Phone: ML Kit camera scanner. Browser: null (the caller
 * falls back to the BarcodeDetector camera view or typing the code).
 */
export async function scanNative(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  const { BarcodeScanner } = await import('@capacitor-mlkit/barcode-scanning');
  const perm = await BarcodeScanner.requestPermissions();
  if (perm.camera !== 'granted' && perm.camera !== 'limited') throw new Error('camera');
  const { barcodes } = await BarcodeScanner.scan();
  return barcodes[0]?.rawValue ?? null;
}

export const isNative = () => Capacitor.isNativePlatform();

/**
 * Android back button: closes the topmost sheet or overlay (they all close on Escape), else goes back a page,
 * else leaves the app from a main tab.
 */
export function initBackButton(router: Router) {
  if (!Capacitor.isNativePlatform()) return;
  void import('@capacitor/app').then(({ App }) =>
    App.addListener('backButton', () => {
      const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
      document.dispatchEvent(ev);
      if (ev.defaultPrevented) return;
      const tab = ['/overview', '/food', '/plan', '/profile'].includes(router.url.split('?')[0]);
      if (tab) void App.exitApp();
      else history.back();
    }),
  );
}
