import { Component, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { BackupService } from '../../core/services/backup.service';
import { BookService } from '../../core/services/book.service';
import { PageTitleService } from '../../core/services/page-title.service';
import { WifiTransfer } from './wifi-transfer/wifi-transfer';

const ERRORS: Record<string, string> = {
  BIBLIOTECA_VACIA: 'Tu biblioteca está vacía, no hay nada que respaldar.',
  RESPALDO_INVALIDO: 'Este archivo no es un respaldo válido de la biblioteca.',
};

@Component({
  selector: 'app-backup',
  standalone: true,
  imports: [WifiTransfer],
  templateUrl: './backup.html',
})
export class Backup implements OnInit, OnDestroy {
  private router = inject(Router);
  private backup = inject(BackupService);
  private bookService = inject(BookService);
  private pageTitle = inject(PageTitleService);

  bookCount = signal(0);
  busy = signal<'export' | 'restore' | null>(null);
  progress = signal<{ done: number; total: number } | null>(null);
  message = signal<string | null>(null);
  isError = signal(false);
  restoredSomething = signal(false);

  async ngOnInit(): Promise<void> {
    this.pageTitle.setTitle('Respaldo');
    this.pageTitle.enableBack();
    await this.refreshCount();
  }

  ngOnDestroy(): void {
    this.pageTitle.clear();
  }

  goBack(): void {
    this.router.navigate(['/home']);
  }

  async export(): Promise<void> {
    await this.run('export', async () => {
      await this.backup.exportLibrary((done, total) => this.progress.set({ done, total }));
      this.show('Respaldo generado.', false);
    });
  }

  async onFileChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // permite elegir el mismo archivo otra vez
    if (!file) return;

    await this.run('restore', async () => {
      const r = await this.backup.restoreLibrary(file, (done, total) =>
        this.progress.set({ done, total }),
      );
      const parts = [`${r.imported} restaurados`];
      if (r.skipped) parts.push(`${r.skipped} ya existían`);
      if (r.failed) parts.push(`${r.failed} con error`);
      this.show(parts.join(' · '), r.failed > 0);
      this.restoredSomething.set(r.imported > 0);
      await this.refreshCount();
    });
  }

  /** Se llama cuando termina (bien o a medias) una recepción por WiFi. */
  async onReceived(): Promise<void> {
    const before = this.bookCount();
    await this.refreshCount();
    if (this.bookCount() > before) this.restoredSomething.set(true);
  }

  private async refreshCount(): Promise<void> {
    this.bookCount.set((await this.bookService.getAllBooks()).length);
  }

  private async run(kind: 'export' | 'restore', fn: () => Promise<void>): Promise<void> {
    this.busy.set(kind);
    this.progress.set(null);
    this.message.set(null);
    this.restoredSomething.set(false);
    try {
      await fn();
    } catch (err) {
      console.error(err);
      this.show(ERRORS[(err as Error)?.message] ?? 'Algo salió mal. Intenta de nuevo.', true);
    } finally {
      this.busy.set(null);
      this.progress.set(null);
    }
  }

  private show(text: string, error: boolean): void {
    this.message.set(text);
    this.isError.set(error);
  }
}