import { Component, inject, output, signal } from '@angular/core';
import { BackupService } from '../../../core/services/backup.service';

const ERRORS: Record<string, string> = {
  BIBLIOTECA_VACIA: 'Tu biblioteca está vacía, no hay nada que respaldar.',
  RESPALDO_INVALIDO: 'Este archivo no es un respaldo válido de la biblioteca.',
};

@Component({
  selector: 'app-backup-actions',
  standalone: true,
  templateUrl: './backup-action.html',
})
export class BackupActions {
  private backup = inject(BackupService);

  restored = output<void>();

  busy = signal<'export' | 'restore' | null>(null);
  progress = signal<{ done: number; total: number } | null>(null);
  message = signal<string | null>(null);
  isError = signal(false);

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
      const r = await this.backup.restoreLibrary(file, (done, total) => this.progress.set({ done, total }));
      const parts = [`${r.imported} restaurados`];
      if (r.skipped) parts.push(`${r.skipped} ya existían`);
      if (r.failed) parts.push(`${r.failed} con error`);
      this.show(parts.join(' · '), r.failed > 0);
      this.restored.emit();
    });
  }

  private async run(kind: 'export' | 'restore', fn: () => Promise<void>): Promise<void> {
    this.busy.set(kind);
    this.progress.set(null);
    this.message.set(null);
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