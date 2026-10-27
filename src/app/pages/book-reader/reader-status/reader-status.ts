import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ButtonModule } from 'primeng/button';

@Component({
  selector: 'app-reader-status',
  standalone: true,
  imports: [ButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
    <div
      class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surface-white dark:bg-surface-white-dark">
      <i class="pi pi-spin pi-spinner text-3xl text-blue dark:text-blue-dark"></i>
      <p class="text-sm text-muted dark:text-muted-dark">Abriendo libro…</p>
    </div>
    }

    @if (error(); as message) {
    <div class="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
      <i class="pi pi-exclamation-triangle text-3xl text-danger dark:text-danger-dark"></i>
      <p class="text-sm text-muted dark:text-muted-dark">{{ message }}</p>
      <p-button label="Volver a la biblioteca" [text]="true" (onClick)="back.emit()" />
    </div>
    }
  `,
})
export class ReaderStatus {
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly back = output<void>();
}