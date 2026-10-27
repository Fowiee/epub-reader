import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { BookWithCover } from '../book-card/book-card';
import { ProgressPipe } from '../pipes/progress.pipe';
import { TimeAgoPipe } from '../pipes/time-ago.pipe';

@Component({
  selector: 'app-continue-reading',
  standalone: true,
  imports: [ProgressPipe, TimeAgoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mb-8" aria-labelledby="continue-title">
      <h2 id="continue-title" class="mb-3 text-lg font-semibold text-main dark:text-main-dark">Seguir leyendo</h2>

      <div
        class="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        @for (book of books(); track book.id) {
        <button type="button" (click)="openBook.emit(book)"
          class="group flex w-[85%] shrink-0 snap-start gap-4 rounded-2xl border border-border dark:border-border-dark bg-surface-alt dark:bg-surface-alt-dark p-3 text-left active:opacity-80 sm:w-96">
          <!-- Portada -->
          <div
            class="relative aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-lg border border-border dark:border-border-dark bg-surface-white dark:bg-surface-white-dark shadow-md">
            @if (book.coverSrc) {
            <img [src]="book.coverSrc" [alt]="'Portada de ' + book.title" class="h-full w-full object-cover"
              loading="lazy" />
            } @else {
            <div class="flex h-full w-full items-center justify-center">
              <i class="pi pi-book text-2xl text-muted dark:text-muted-dark"></i>
            </div>
            }
          </div>

          <!-- Info -->
          <div class="flex min-w-0 flex-1 flex-col py-0.5">
            <p class="line-clamp-2 text-base font-semibold leading-snug text-main dark:text-main-dark">
              {{ book.title }}
            </p>
            @if (book.author) {
            <p class="mt-0.5 truncate text-sm text-muted dark:text-muted-dark">{{ book.author }}</p>
            }

            <div class="mt-auto">
              <div class="mb-1.5 flex items-baseline justify-between text-xs">
                <span class="font-semibold text-blue dark:text-blue-dark">{{ book.progress | progress }} %</span>
                <span class="text-muted dark:text-muted-dark">{{ book.lastReadAt | timeAgo }}</span>
              </div>
              <div class="h-1.5 w-full overflow-hidden rounded-full bg-border dark:bg-border-dark" role="progressbar"
                [attr.aria-valuenow]="book.progress | progress" aria-valuemin="0" aria-valuemax="100"
                [attr.aria-label]="'Progreso de ' + book.title">
                <div class="h-full rounded-full bg-blue dark:bg-blue-dark transition-[width] duration-500"
                  [style.width.%]="book.progress | progress"></div>
              </div>
              <span class="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-blue dark:text-blue-dark">
                <i class="pi pi-play text-xs"></i> Continuar
              </span>
            </div>
          </div>
        </button>
        }
      </div>
    </section>
  `,
})
export class ContinueReading {
  readonly books = input.required<BookWithCover[]>();
  readonly openBook = output<BookWithCover>();
}