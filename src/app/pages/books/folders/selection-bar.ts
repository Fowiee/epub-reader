import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Folder } from '../../../core/models/database.model';

@Component({
  selector: 'app-selection-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-border dark:border-border-dark bg-surface-white dark:bg-surface-white-dark px-4 py-3 [padding-bottom:max(0.75rem,env(safe-area-inset-bottom))]">
      <button type="button" (click)="cancelled.emit()" class="px-3 py-2 text-sm text-muted dark:text-muted-dark">
        Cancelar
      </button>
      <span class="flex-1 text-center text-sm text-main dark:text-main-dark">
        {{ count() }} {{ count() === 1 ? 'seleccionado' : 'seleccionados' }}
      </span>
      <button type="button" (click)="apply.emit()" [disabled]="count() === 0"
        class="rounded-lg bg-blue dark:bg-blue-dark px-4 py-2 text-sm font-semibold text-white dark:text-surface-white-dark disabled:opacity-40">
        @if (target(); as t) { Mover a «{{ t.name }}» } @else { Mover a… }
      </button>
    </div>
  `,
})
export class SelectionBar {
  readonly count = input.required<number>();
  readonly target = input<Folder | null>(null);

  readonly cancelled = output<void>();
  readonly apply = output<void>();
}