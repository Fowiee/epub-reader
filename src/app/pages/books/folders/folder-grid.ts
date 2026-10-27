import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Folder } from '../../../core/models/database.model';

@Component({
  selector: 'app-folder-grid',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mb-8" aria-labelledby="folders-title">
      <h2 id="folders-title" class="mb-3 text-lg font-semibold text-main dark:text-main-dark">Carpetas</h2>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        @for (folder of folders(); track folder.id) {
        <button type="button" (click)="openFolder.emit(folder)"
          class="flex items-center gap-3 rounded-xl border border-border dark:border-border-dark bg-surface-alt dark:bg-surface-alt-dark p-3 text-left active:opacity-80">
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-soft dark:bg-blue-soft-dark text-blue dark:text-blue-dark">
            <i class="pi pi-folder text-lg"></i>
          </span>
          <div class="min-w-0">
            <p class="truncate text-sm font-semibold text-main dark:text-main-dark">{{ folder.name }}</p>
            <p class="text-xs text-muted dark:text-muted-dark">
              {{ folder.bookCount }} {{ folder.bookCount === 1 ? 'libro' : 'libros' }}
            </p>
          </div>
        </button>
        }
      </div>
    </section>
  `,
})
export class FolderGrid {
  readonly folders = input.required<Folder[]>();
  readonly openFolder = output<Folder>();
}