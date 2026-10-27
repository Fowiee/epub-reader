import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Book } from '../../../core/models/database.model';
import { BookCard, BookWithCover } from '../book-card/book-card';

@Component({
  selector: 'app-book-grid',
  standalone: true,
  imports: [BookCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="books-title">
      @if (title(); as t) {
      <h2 id="books-title" class="mb-3 text-lg font-semibold text-main dark:text-main-dark">{{ t }}</h2>
      }
      <div class="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        @for (book of books(); track book.id) {
        <div class="relative">
          <app-book-card [book]="book" (openBook)="openBook.emit(book)" (deleteBook)="remove.emit(book)"
            (togglePin)="pin.emit(book)" />

          @if (selectionMode()) {
          <!-- Overlay que intercepta los clics del card mientras se selecciona -->
          <button type="button" (click)="toggleSelect.emit(book)" class="absolute inset-0 z-10 rounded-xl"
            [class]="isSelected(book) ? 'ring-4 ring-blue dark:ring-blue-dark' : ''"
            [attr.aria-label]="'Seleccionar ' + book.title" [attr.aria-pressed]="isSelected(book)">
            <span class="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border-2 text-xs"
              [class]="isSelected(book)
                ? 'bg-blue border-blue text-white dark:bg-blue-dark dark:border-blue-dark dark:text-surface-white-dark'
                : 'bg-surface-white/80 border-border text-transparent dark:bg-surface-white-dark/80 dark:border-border-dark'">
              <i class="pi pi-check"></i>
            </span>
          </button>
          }
        </div>
        }
      </div>
    </section>
  `,
})
export class BookGrid {
  readonly books = input.required<BookWithCover[]>();
  readonly title = input<string | null>(null);
  readonly selectionMode = input(false);
  readonly selectedIds = input<Set<number>>(new Set());

  readonly openBook = output<BookWithCover>();
  readonly remove = output<BookWithCover>();
  readonly pin = output<BookWithCover>();
  readonly toggleSelect = output<BookWithCover>();

  protected isSelected(book: Book): boolean {
    return !!book.id && this.selectedIds().has(book.id);
  }
}