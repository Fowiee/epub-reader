import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Folder } from '../../../core/models/database.model';

@Component({
  selector: 'app-folder-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-5 flex items-center gap-3">
      <button type="button" (click)="back.emit()" aria-label="Volver a la biblioteca"
        class="flex h-10 w-10 items-center justify-center rounded-full border border-border dark:border-border-dark bg-surface-alt dark:bg-surface-alt-dark text-main dark:text-main-dark active:opacity-70">
        <i class="pi pi-arrow-left"></i>
      </button>
      <div class="min-w-0 flex-1">
        <h2 class="truncate text-xl font-semibold text-main dark:text-main-dark">{{ folder().name }}</h2>
        <p class="text-xs text-muted dark:text-muted-dark">
          {{ folder().bookCount }} {{ folder().bookCount === 1 ? 'libro' : 'libros' }}
        </p>
      </div>
      <button type="button" (click)="remove.emit()" aria-label="Eliminar carpeta"
        class="flex h-10 w-10 items-center justify-center rounded-full text-danger dark:text-danger-dark active:opacity-70">
        <i class="pi pi-trash"></i>
      </button>
    </div>
  `,
})
export class FolderHeader {
  readonly folder = input.required<Folder>();
  readonly back = output<void>();
  readonly remove = output<void>();
}