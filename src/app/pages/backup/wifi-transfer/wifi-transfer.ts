import { Component, OnDestroy, effect, inject, output, signal } from '@angular/core';
import { toDataURL } from 'qrcode';

import { QrScanService } from '../../../core/services/qr-scan.service';
import { WifiTransferService, type Progress } from '../../../core/services/wifi-transfer.service';

@Component({
  selector: 'app-wifi-transfer',
  standalone: true,
  templateUrl: './wifi-transfer.html',
})
export class WifiTransfer implements OnDestroy {
  private scanner = inject(QrScanService);
  protected transfer = inject(WifiTransferService);

  readonly received = output<void>();

  protected qr = signal('');
  protected receiving = signal(false);
  protected progress = signal<Progress | null>(null);
  protected message = signal('');
  protected isError = signal(false);

  constructor() {
    effect(() => {
      const ticket = this.transfer.ticket();
      this.qr.set('');
      if (ticket) void toDataURL(ticket, { width: 512, margin: 2 }).then((url) => this.qr.set(url));
    });
  }

  ngOnDestroy(): void {
    void this.transfer.stopSending();
  }

  protected send(): void {
    this.message.set('');
    void this.transfer.startSending();
  }

  protected async receive(): Promise<void> {
    this.receiving.set(true);
    this.message.set('');
    this.progress.set(null);
    try {
      await this.transfer.stopSending();
      const raw = await this.scanner.scan();
      if (!raw) return;
      const r = await this.transfer.receive(raw, (p) => this.progress.set(p));
      this.isError.set(r.failed > 0);
      this.message.set(`${r.imported} recibidos, ${r.skipped} ya existían, ${r.failed} con error.`);
    } catch (err) {
      console.error(err);
      this.isError.set(true);
      this.message.set(err instanceof Error ? err.message : String(err));
    } finally {
      this.receiving.set(false);
      this.progress.set(null);
      this.received.emit(); // aun si falló a medias, pueden haber llegado libros
    }
  }
}