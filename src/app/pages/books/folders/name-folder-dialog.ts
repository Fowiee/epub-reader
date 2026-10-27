import { ChangeDetectionStrategy, Component, output, signal } from '@angular/core';
import { DialogShell } from './dialog-shell';

@Component({
  selector: 'app-name-folder-dialog',
  standalone: true,
  imports: [DialogShell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialog-shell labelledBy="new-folder-title">
      <h3 id="new-folder-title" class="mb-3 text-base font-semibold text-main dark:text-main-dark">Nueva carpeta</h3>
      <input type="text" maxlength="40" placeholder="Nombre de la carpeta" [value]="name()"
        (input)="name.set($any($event.target).value)" (keydown.enter)="submit()"
        class="w-full rounded-lg border border-border dark:border-border-dark bg-surface-alt dark:bg-surface-alt-dark px-3 py-2 text-sm text-main dark:text-main-dark" />
      <div class="mt-4 flex justify-end gap-2">
        <button type="button" (click)="cancelled.emit()"
          class="px-3 py-2 text-sm text-muted dark:text-muted-dark">Cancelar</button>
        <button type="button" (click)="submit()" [disabled]="!name().trim()"
          class="rounded-lg bg-blue dark:bg-blue-dark px-4 py-2 text-sm font-semibold text-white dark:text-surface-white-dark disabled:opacity-40">
          Crear
        </button>
      </div>
    </app-dialog-shell>
  `,
})
export class NameFolderDialog {
  protected readonly name = signal('');

  readonly confirmed = output<string>();
  readonly cancelled = output<void>();

  protected submit(): void {
    const value = this.name().trim();
    if (value) this.confirmed.emit(value);
  }
}