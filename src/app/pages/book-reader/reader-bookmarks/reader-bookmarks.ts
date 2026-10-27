import { Injectable, computed, inject, signal } from '@angular/core';
import { Bookmark } from '../../../core/models/database.model';
import { BookmarkService } from '../../../core/services/book-mark.service';
import { EpubPageThumbnailsService } from '../../../core/services/epub-page-thumbnails.service';
import { ReaderPosition } from '../reader-position/reader-position';

@Injectable()
export class ReaderBookmarks {
  private readonly service = inject(BookmarkService);
  private readonly thumbnails = inject(EpubPageThumbnailsService);
  private readonly position = inject(ReaderPosition);

  readonly items = signal<Bookmark[]>([]);
  private bookId = 0;

  readonly isCurrentPageMarked = computed(() => {
    const cfi = this.position.cfi();
    return !!cfi && this.items().some((b) => b.cfi === cfi);
  });

  /** Depende de pageCfis: se recalcula cuando terminan de generarse las locations. */
  readonly pageIndices = computed(() => {
    if (this.position.pageCfis().length === 0) return [];
    const indices = new Set<number>();
    for (const b of this.items()) {
      const i = this.thumbnails.getLocationIndexForCfi(b.cfi);
      if (i >= 0) indices.add(i);
    }
    return [...indices];
  });

  async load(bookId: number): Promise<void> {
    this.bookId = bookId;
    this.items.set(await this.service.getBookmarksForBook(bookId));
  }

  async toggle(): Promise<void> {
    const cfi = this.position.cfi();
    if (!cfi) return;

    try {
      const existing = this.items().find((b) => b.cfi === cfi);
      if (existing?.id) {
        await this.service.deleteBookmark(existing.id);
      } else {
        await this.service.addBookmark({ bookId: this.bookId, cfi, createdAt: Date.now() });
      }
      this.items.set(await this.service.getBookmarksForBook(this.bookId));
    } catch (err) {
      console.error('Error actualizando marcador:', err);
    }
  }
}