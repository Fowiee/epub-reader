import { ChangeDetectionStrategy, Component, output } from '@angular/core';

@Component({
  selector: 'app-empty-library',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-border dark:border-border-dark bg-surface-alt dark:bg-surface-alt-dark px-6 py-16 text-center">
      <span
        class="flex h-16 w-16 items-center justify-center rounded-full bg-blue-soft dark:bg-blue-soft-dark text-blue dark:text-blue-dark">
        <i class="pi pi-book text-2xl"></i>
      </span>
      <div>
        <p class="font-semibold text-main dark:text-main-dark">Tu biblioteca está vacía</p>
        <p class="mt-1 text-sm text-muted dark:text-muted-dark">Importa un EPUB para empezar a leer.</p>
      </div>
      <button type="button" (click)="importEpub.emit()"
        class="rounded-xl bg-blue dark:bg-blue-dark px-5 py-2.5 text-sm font-semibold text-white dark:text-surface-white-dark active:opacity-80">
        Importar EPUB
      </button>
    </div>
  `,
})
export class EmptyLibrary {
  readonly importEpub = output<void>();
}