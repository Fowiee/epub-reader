import { Injectable } from '@angular/core';
import { BarcodeFormat, BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import { Capacitor } from '@capacitor/core';

/** Envuelve el plugin de escaneo para que ningún componente dependa de él. */
@Injectable({ providedIn: 'root' })
export class QrScanService {
  /** En el navegador (desarrollo) no hay escáner nativo: el componente ofrece captura manual. */
  readonly isNative = Capacitor.isNativePlatform();

  /** Abre el lector y devuelve el texto del QR; null si el usuario lo cierra sin escanear. */
  async scan(): Promise<string | null> {
    if (Capacitor.getPlatform() === 'android') {
      const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
      if (!available) {
        await BarcodeScanner.installGoogleBarcodeScannerModule();
        throw new Error('Se está instalando el módulo de escaneo de Google. Espera unos segundos e inténtalo de nuevo.');
      }
    }

    try {
      const { barcodes } = await BarcodeScanner.scan({ formats: [BarcodeFormat.QrCode] });
      return barcodes[0]?.rawValue ?? null;
    } catch (err) {
      if (/cancel/i.test(err instanceof Error ? err.message : String(err))) return null;
      throw err;
    }
  }
}