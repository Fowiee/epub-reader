import { Injectable, computed, inject, signal } from '@angular/core';
import { Highlight } from '../../../core/models/database.model';
import { HighlightService } from '../../../core/services/highlight.service';
import { EpubReaderService } from '../../../core/services/epub-reader.service';

export interface PendingSelection {
  cfiRange: string;
  text: string;
}

/** Estado y acciones de subrayado de UN lector abierto (se provee a nivel de componente). */
@Injectable()
export class ReaderHighlights {
  private service = inject(HighlightService);
  private reader = inject(EpubReaderService);

  readonly colors = ['#FFEB3B', '#A8D46C', '#5FD3E8', '#F48FB1'];

  readonly items = signal<Highlight[]>([]);
  readonly pending = signal<PendingSelection | null>(null);
  readonly active = signal<Highlight | null>(null);
  readonly barVisible = computed(() => !!this.pending() || !!this.active());

  private bookId = 0;
  private lastTapAt = 0;

  /** Carga los subrayados guardados y los pinta en el libro ya abierto. */
  async load(bookId: number): Promise<void> {
    this.bookId = bookId;
    try {
      const list = await this.service.getHighlightsForBook(bookId);
      this.items.set(list);
      list.forEach((h) => this.render(h));
    } catch (err) {
      console.error('Error cargando subrayados:', err);
    }
  }

  /** El usuario seleccionó texto. */
  select(sel: PendingSelection): void {
    this.active.set(null);
    this.pending.set(sel);
  }

  /** Cierra la barra sin tocar la selección nativa (p. ej. al cambiar de página). */
  reset(): void {
    this.pending.set(null);
    this.active.set(null);
  }

  /** Cierra la barra y quita la selección nativa. */
  close(): void {
    this.reader.clearSelection();
    this.reset();
  }

  /** true si acabamos de tocar un subrayado (evita que el mismo toque alterne el modo inmersivo). */
  justTapped(): boolean {
    return Date.now() - this.lastTapAt < 300;
  }

  pickColor(color: string): Promise<void> {
    return this.active() ? this.changeColor(color) : this.create(color);
  }

  async deleteActive(): Promise<void> {
    const h = this.active();
    if (!h?.id) return;
    try {
      await this.service.deleteHighlight(h.id);
      this.reader.removeHighlight(h.cfiRange);
      this.items.update((list) => list.filter((x) => x.id !== h.id));
    } catch (err) {
      console.error('Error borrando subrayado:', err);
    }
    this.active.set(null);
  }

  private async create(color: string): Promise<void> {
    const sel = this.pending();
    if (!sel) return;
    try {
      const highlight: Highlight = {
        bookId: this.bookId,
        cfiRange: sel.cfiRange,
        text: sel.text,
        color,
        createdAt: Date.now(),
      };
      highlight.id = await this.service.addHighlight(highlight);
      this.items.update((list) => [highlight, ...list]);
      this.render(highlight);
    } catch (err) {
      console.error('Error guardando subrayado:', err);
    }
    this.close();
  }

  private async changeColor(color: string): Promise<void> {
    const h = this.active();
    if (!h?.id || h.color === color) return;
    try {
      await this.service.updateColor(h.id, color);
      const updated = { ...h, color };
      this.reader.removeHighlight(h.cfiRange);
      this.render(updated);
      this.items.update((list) => list.map((x) => (x.id === h.id ? updated : x)));
      this.active.set(updated);
    } catch (err) {
      console.error('Error cambiando color:', err);
    }
  }

  private render(h: Highlight): void {
    this.reader.addHighlight(h.cfiRange, h.color, () => {
      this.lastTapAt = Date.now();
      this.pending.set(null);
      this.active.set(this.items().find((x) => x.id === h.id) ?? h);
    });
  }
}