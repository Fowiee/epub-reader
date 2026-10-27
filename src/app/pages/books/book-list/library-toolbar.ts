import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { SlidingIndicator } from '../../../shared/sliding-indicator';
import { BookFilter } from '../book.store';

@Component({
  selector: 'app-library-toolbar',
  standalone: true,
  imports: [SlidingIndicator],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Buscador -->
    <div class="relative mb-3">
      <i
        class="pi pi-search pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted dark:text-muted-dark"></i>
      <input type="search" [value]="searchTerm()" (input)="searchChange.emit($any($event.target).value)"
        placeholder="Buscar por título o autor" aria-label="Buscar libros"
        class="w-full rounded-xl border border-border dark:border-border-dark bg-surface-alt dark:bg-surface-alt-dark py-2.5 pl-10 pr-10 text-sm text-main dark:text-main-dark placeholder:text-muted dark:placeholder:text-muted-dark focus:outline-2 focus:outline-blue dark:focus:outline-blue-dark" />
      @if (searchTerm()) {
      <button type="button" (click)="searchChange.emit('')" aria-label="Borrar búsqueda"
        class="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted dark:text-muted-dark">
        <i class="pi pi-times text-xs"></i>
      </button>
      }
    </div>

    <!-- Filtros + contador -->
    <div class="mb-5 flex items-center justify-between gap-3">
      <div
        class="min-w-0 max-w-[18rem] flex-1 rounded-full border border-border dark:border-border-dark bg-surface-alt dark:bg-surface-alt-dark p-1">
        <div role="tablist" aria-label="Filtrar libros" class="relative grid grid-cols-3">
          <app-sliding-indicator [count]="filters().length" [activeIndex]="activeIndex()"
            shapeClass="rounded-full bg-blue dark:bg-blue-dark" />

          @for (f of filters(); track f.value) {
          <button type="button" role="tab" [attr.aria-selected]="filter() === f.value"
            (click)="filterChange.emit(f.value)"
            class="relative z-10 truncate rounded-full px-2 py-1.5 text-center text-sm font-medium transition-colors duration-200"
            [class]="filter() === f.value
              ? 'text-white dark:text-surface-white-dark'
              : 'text-muted dark:text-muted-dark'">
            {{ f.label }}
          </button>
          }
        </div>
      </div>

      <p class="shrink-0 text-sm text-muted dark:text-muted-dark" aria-live="polite">
        <span class="font-semibold text-main dark:text-main-dark">{{ count() }}</span>
        {{ count() === 1 ? 'libro' : 'libros' }}
      </p>
    </div>
  `,
})
export class LibraryToolbar {
  readonly searchTerm = input.required<string>();
  readonly filter = input.required<BookFilter>();
  readonly filters = input.required<{ value: BookFilter; label: string }[]>();
  readonly count = input.required<number>();

  readonly searchChange = output<string>();
  readonly filterChange = output<BookFilter>();

  protected readonly activeIndex = computed(() =>
    this.filters().findIndex((f) => f.value === this.filter())
  );
}