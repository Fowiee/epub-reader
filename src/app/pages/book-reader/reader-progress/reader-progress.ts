import { Injectable, OnDestroy, inject } from '@angular/core';
import { ReaderLocation } from '../../../core/services/epub-reader.service';
import { ReadingProgressService } from '../../../core/services/reading-progress.service';

const SAVE_DEBOUNCE_MS = 600;

/** Guarda el progreso con debounce. Al destruirse (salir del lector) hace un último guardado. */
@Injectable()
export class ReaderProgress implements OnDestroy {
  private service = inject(ReadingProgressService);

  private bookId = 0;
  private savedPercentage = 0;
  private locationsReady = false;
  private pending: ReaderLocation | null = null;
  private timer?: ReturnType<typeof setTimeout>;
  private onFinished: () => void = () => { };

  init(bookId: number, savedPercentage: number, onFinished: () => void): void {
    this.bookId = bookId;
    this.savedPercentage = savedPercentage;
    this.onFinished = onFinished;
  }

  /** Hasta que existan las locations, epub.js devuelve 0%: no hay que sobrescribir el valor guardado. */
  markLocationsReady(): void {
    this.locationsReady = true;
  }

  schedule(location: ReaderLocation): void {
    this.pending = location;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), SAVE_DEBOUNCE_MS);
  }

  /** Guarda de inmediato la última ubicación pendiente, si la hay. */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    const location = this.pending;
    if (!location) return;
    this.pending = null;

    try {
      const reachedEnd = await this.service.saveProgress({
        bookId: this.bookId,
        cfi: location.cfi,
        percentage: this.locationsReady ? location.percentage : this.savedPercentage,
        updatedAt: Date.now(),
      });
      if (reachedEnd) this.onFinished();
    } catch (err) {
      console.error('Error guardando progreso:', err);
    }
  }

  ngOnDestroy(): void {
    this.flush();
  }
}