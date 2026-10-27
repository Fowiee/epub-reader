import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Barra flotante: aparece al seleccionar texto o tocar un subrayado. */
@Component({
  selector: 'app-highlight-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="absolute inset-x-0 bottom-3 z-20 flex justify-center px-4">
      <div
        class="flex items-center gap-1 rounded-full border border-border bg-surface-white/95 px-2 py-1 shadow-lg backdrop-blur-md dark:border-border-dark dark:bg-surface-white-dark/95">
        @for (c of colors(); track c) {
        <button type="button" (click)="pick.emit(c)" [attr.aria-label]="'Subrayar con color ' + c"
          class="flex h-10 w-10 items-center justify-center">
          <span class="h-7 w-7 rounded-full ring-offset-2 ring-offset-surface-white dark:ring-offset-surface-white-dark"
            [style.background-color]="c" [class.ring-2]="activeColor() === c" [class.ring-main]="activeColor() === c"
            [class.dark:ring-main-dark]="activeColor() === c"></span>
        </button>
        }

        @if (canDelete()) {
        <button type="button" (click)="remove.emit()" aria-label="Borrar subrayado"
          class="flex h-10 w-10 items-center justify-center text-muted active:opacity-50 hover:text-danger dark:text-muted-dark dark:hover:text-danger-dark">
          <i class="pi pi-trash"></i>
        </button>
        }

        <button type="button" (click)="closed.emit()" aria-label="Cerrar"
          class="flex h-10 w-10 items-center justify-center text-muted active:opacity-50 dark:text-muted-dark">
          <i class="pi pi-times"></i>
        </button>
      </div>
    </div>
  `,
})
export class HighlightBar {
  readonly colors = input.required<readonly string[]>();
  readonly activeColor = input<string | null>(null);
  readonly canDelete = input(false);

  readonly pick = output<string>();
  readonly remove = output<void>();
  readonly closed = output<void>();
}