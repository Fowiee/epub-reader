import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Folder } from '../../../core/models/database.model';
import { DialogShell } from './dialog-shell';

@Component({
  selector: 'app-move-dialog',
  standalone: true,
  imports: [DialogShell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialog-shell labelledBy="move-title">
      <h3 id="move-title" class="mb-3 text-base font-semibold text-main dark:text-main-dark">Mover a…</h3>
      <div class="flex max-h-72 flex-col gap-2 overflow-y-auto">
        @if (currentFolderId() !== null) {
        <button type="button" (click)="selected.emit(null)"
          class="flex items-center gap-3 rounded-lg border border-border dark:border-border-dark bg-surface-alt dark:bg-surface-alt-dark px-3 py-2 text-left text-sm text-main dark:text-main-dark">
          <i class="pi pi-book"></i> Biblioteca (sin carpeta)
        </button>
        }
        @for (f of folders(); track f.id) {
        @if (f.id !== currentFolderId()) {
        <button type="button" (click)="selected.emit(f.id)"
          class="flex items-center gap-3 rounded-lg border border-border dark:border-border-dark bg-surface-alt dark:bg-surface-alt-dark px-3 py-2 text-left text-sm text-main dark:text-main-dark">
          <i class="pi pi-folder"></i> {{ f.name }}
        </button>
        }
        }
        <button type="button" (click)="newFolder.emit()"
          class="flex items-center gap-3 rounded-lg border border-dashed border-border dark:border-border-dark px-3 py-2 text-left text-sm text-blue dark:text-blue-dark">
          <i class="pi pi-folder-plus"></i> Nueva carpeta…
        </button>
      </div>
      <div class="mt-4 flex justify-end">
        <button type="button" (click)="cancelled.emit()"
          class="px-3 py-2 text-sm text-muted dark:text-muted-dark">Cancelar</button>
      </div>
    </app-dialog-shell>
  `,
})
export class MoveDialog {
  readonly folders = input.required<Folder[]>();
  readonly currentFolderId = input<number | null>(null);

  readonly selected = output<number | null>();
  readonly newFolder = output<void>();
  readonly cancelled = output<void>();
}