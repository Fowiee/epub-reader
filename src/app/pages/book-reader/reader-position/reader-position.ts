import { Injectable, inject, signal } from '@angular/core';
import { EpubReaderService, ReaderLocation } from '../../../core/services/epub-reader.service';
import { EpubPageThumbnailsService } from '../../../core/services/epub-page-thumbnails.service';

/** Dónde está el lector: ubicación actual, páginas (locations), navegación y carrusel. */
@Injectable()
export class ReaderPosition {
  private readonly reader = inject(EpubReaderService);
  private readonly thumbnails = inject(EpubPageThumbnailsService);

  readonly cfi = signal<string | null>(null);
  readonly percentage = signal(0);
  readonly pageCfis = signal<string[]>([]);
  readonly pageIndex = signal(-1);
  readonly carouselOpen = signal(false);

  private container?: HTMLElement;
  private turning = false;

  /** El elemento que se anima al pasar de página. */
  attach(container: HTMLElement): void {
    this.container = container;
  }

  /** Porcentaje guardado, para mostrarlo antes de que epub.js dé su primera ubicación. */
  restore(savedPercentage: number): void {
    if (savedPercentage) this.percentage.set(Math.round(savedPercentage * 10) / 10);
  }

  update(location: ReaderLocation): void {
    this.cfi.set(location.cfi);
    this.percentage.set(location.percentage);
    this.pageIndex.set(this.thumbnails.getLocationIndexForCfi(location.cfi));
  }

  /** Costoso: genera las locations y publica las páginas. */
  async buildPages(): Promise<void> {
    await this.reader.generateLocations();
    this.pageCfis.set(this.thumbnails.getPageCfis());
    const cfi = this.cfi();
    if (cfi) this.pageIndex.set(this.thumbnails.getLocationIndexForCfi(cfi));
  }

  next(): Promise<void> {
    return this.turn('next');
  }

  prev(): Promise<void> {
    return this.turn('prev');
  }

  async goTo(target: string): Promise<void> {
    await this.reader.goTo(target);
  }

  async goToPage(index: number): Promise<void> {
    const cfi = this.pageCfis()[index];
    if (cfi) await this.reader.goTo(cfi);
    this.carouselOpen.set(false);
  }

  toggleCarousel(): void {
    this.carouselOpen.update((v) => !v);
  }

  /** Salida (fundido + deslizamiento), cambio de página con el contenedor invisible, entrada desde el lado contrario. */
  private async turn(direction: 'next' | 'prev'): Promise<void> {
    if (this.turning) return; // ignora toques mientras dura la animación
    this.turning = true;

    const el = this.container;
    const animate = !!el && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const shift = direction === 'next' ? -24 : 24;

    try {
      if (animate) {
        await el.animate(
          [
            { opacity: 1, transform: 'translateX(0)' },
            { opacity: 0, transform: `translateX(${shift}px)` },
          ],
          { duration: 120, easing: 'ease-in', fill: 'forwards' }
        ).finished;
      }

      await (direction === 'next' ? this.reader.next() : this.reader.prev());

      if (animate) {
        await el.animate(
          [
            { opacity: 0, transform: `translateX(${-shift}px)` },
            { opacity: 1, transform: 'translateX(0)' },
          ],
          { duration: 180, easing: 'ease-out', fill: 'both' }
        ).finished;
      }
    } finally {
      el?.getAnimations().forEach((a) => a.cancel()); // quita los fill
      this.turning = false;
    }
  }
}