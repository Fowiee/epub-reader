import { Injectable, NgZone, inject } from '@angular/core';
import ePub, { Book, Rendition, NavItem } from 'epubjs';
import { EpubPageThumbnailsService } from './epub-page-thumbnails.service';
import { ReaderFont } from '../models/common.model';
import { ReaderStyle } from '../models/common.model';
import { BASE_THEME_RULES, buildThemeCss } from './reader-theme.service';

export interface ReaderLocation {
  cfi: string;
  percentage: number; // 0-100
}

export const READER_FONTS: ReaderFont[] = [
  { id: 'original', label: 'Original', css: null },
  { id: 'serif', label: 'Serif', css: "Georgia, 'Times New Roman', serif" },
  { id: 'times', label: 'Times', css: "'Times New Roman', Times, serif" },
  { id: 'sans', label: 'Sans serif', css: "'Helvetica Neue', Helvetica, Arial, sans-serif" },
  { id: 'roboto', label: 'Roboto', css: "Roboto, 'Segoe UI', sans-serif" },
  { id: 'mono', label: 'Monoespaciada', css: "'Courier New', Courier, monospace" },
  { id: 'cursive', label: 'Cursiva', css: "'Segoe Script', 'Brush Script MT', 'Comic Sans MS', cursive" },
];

const OPEN_TIMEOUT_MS = 15000;
const THEME_STYLE_ID = 'app-theme-style';

/** Lo mínimo que usamos del objeto Contents de epub.js (su tipado no coincide con el runtime). */
interface ContentsLike {
  document?: Document;
  window?: Window;
}

@Injectable({ providedIn: 'root' })
export class EpubReaderService {
  private zone = inject(NgZone);
  private thumbnails = inject(EpubPageThumbnailsService);

  private book?: Book;
  private rendition?: Rendition;
  private relayoutTimer?: ReturnType<typeof setTimeout>;

  /**
   * Fuente de verdad del estilo: se usa para pintar la página visible y
   * para repintar cada página nueva que epub.js renderice.
   */
  private style: ReaderStyle = { isDark: false, fontFamily: null, lineHeight: null };

  // ───────────────────────── Apertura ─────────────────────────

  /** Abre un EPUB desde sus bytes y lo renderiza en `container`. Reemplaza cualquier libro abierto. */
  async open(data: ArrayBuffer, container: HTMLElement, startCfi?: string): Promise<void> {
    this.destroy();

    const book = ePub(data);
    this.book = book;
    const watcher = this.watchEpubErrors();

    try {
      await withTimeout(
        Promise.race([this.render(book, container, startCfi), watcher.failure]),
        OPEN_TIMEOUT_MS
      );
      this.thumbnails.attach(book);
    } catch (err) {
      this.destroy();
      throw err;
    } finally {
      watcher.stop();
    }
  }

  private async render(book: Book, container: HTMLElement, startCfi?: string): Promise<void> {
    await book.ready;

    // Si algún ítem del spine no tiene href, el EPUB está mal armado y epub.js
    // reventaría en pleno render. Mejor cortar aquí con un error claro.
    const spineItems: any[] = (book as any).spine?.items ?? [];
    if (spineItems.length === 0 || spineItems.some((item) => !item.href)) {
      throw new Error('EPUB_CORRUPTO');
    }

    const rendition = book.renderTo(container, {
      width: '100%',
      height: '100%',
      flow: 'paginated',
      // 'none' fuerza una sola columna: con 'auto' en pantallas anchas pueden
      // salir dos columnas más anchas que el contenedor y aparecer scroll horizontal.
      spread: 'none',
    });
    this.rendition = rendition;

    rendition.themes.default(BASE_THEME_RULES);

    // No usamos themes.register()/select(): era inconsistente entre cambios de tema.
    // Mantenemos un único <style id="app-theme-style"> por página y lo reemplazamos entero.
    rendition.hooks.content.register((contents: ContentsLike) => this.applyStyle(contents));

    await rendition.display(startCfi);
  }

  /**
   * Convierte en rechazo de promesa los errores que epub.js deja sueltos
   * (throws síncronos dentro de sus callbacks internos de render), que de
   * otro modo solo aparecen en consola sin que open() se entere.
   */
  private watchEpubErrors(): { failure: Promise<never>; stop: () => void } {
    let stop = () => { };

    const failure = new Promise<never>((_, reject) => {
      const check = (message: string | undefined, event: Event) => {
        if (!isEpubJsError(message)) return;
        event.preventDefault();
        reject(new Error('EPUB_CORRUPTO'));
      };
      const onError = (e: ErrorEvent) => check(e.message, e);
      const onRejection = (e: PromiseRejectionEvent) => check(e.reason?.message, e);

      window.addEventListener('error', onError);
      window.addEventListener('unhandledrejection', onRejection);
      stop = () => {
        window.removeEventListener('error', onError);
        window.removeEventListener('unhandledrejection', onRejection);
      };
    });

    return { failure, stop: () => stop() };
  }

  destroy(): void {
    clearTimeout(this.relayoutTimer);
    this.rendition?.destroy();
    this.book?.destroy();
    this.rendition = undefined;
    this.book = undefined;
  }

  // ───────────────────────── Eventos ─────────────────────────
  // epub.js emite desde dentro del iframe, fuera de la zona de Angular,
  // por eso todos los callbacks se envuelven en zone.run().

  onLocationChanged(callback: (location: ReaderLocation) => void): void {
    const { rendition, book } = this;
    if (!rendition || !book) return;

    rendition.on('relocated', (location: any) => {
      this.zone.run(() => {
        const cfi: string = location.start.cfi;
        const percentage = book.locations.percentageFromCfi(cfi) * 100;
        callback({ cfi, percentage: Math.round(percentage * 10) / 10 });
      });
    });
  }

  /** Se dispara cuando el usuario selecciona texto dentro del libro. */
  onTextSelected(callback: (sel: { cfiRange: string; text: string }) => void): void {
    this.rendition?.on('selected', (cfiRange: string) => {
      const text = this.rendition?.getRange(cfiRange)?.toString().trim() ?? '';
      if (!text) return;
      this.zone.run(() => callback({ cfiRange, text }));
    });
  }

  /** Toque simple (ignora enlaces y toques que cierran una selección). */
  onTap(callback: () => void): void {
    this.rendition?.on('click', (e: MouseEvent, contents: ContentsLike) => {
      if (contents?.window?.getSelection()?.toString()) return;
      if ((e.target as HTMLElement | null)?.closest?.('a')) return;
      this.zone.run(callback);
    });
  }

  clearSelection(): void {
    this.contents().forEach((c) => c.window?.getSelection()?.removeAllRanges());
  }

  // ───────────────────────── Subrayados ─────────────────────────

  addHighlight(cfiRange: string, color: string, onClick: () => void): void {
    this.rendition?.annotations.highlight(
      cfiRange,
      {},
      () => this.zone.run(onClick),
      'app-highlight',
      { fill: color, 'fill-opacity': '0.4', 'mix-blend-mode': 'normal' }
    );
  }

  removeHighlight(cfiRange: string): void {
    this.rendition?.annotations.remove(cfiRange, 'highlight');
  }

  // ───────────────────────── Navegación ─────────────────────────

  async next(): Promise<void> {
    await this.rendition?.next();
  }

  async prev(): Promise<void> {
    await this.rendition?.prev();
  }

  async goTo(cfi: string): Promise<void> {
    await this.rendition?.display(cfi);
  }

  /**
   * Genera el índice de ubicaciones para calcular porcentajes. Es costoso
   * (recorre todo el libro): llámalo una vez por sesión de lectura.
   */
  async generateLocations(): Promise<void> {
    await this.book?.locations.generate(1024);
  }

  async getToc(): Promise<NavItem[]> {
    const navigation = await this.book?.loaded.navigation;
    return navigation?.toc ?? [];
  }

  /** Metadata básica sin necesidad de renderizar nada. */
  async getMetadata(): Promise<{ title: string; author: string; coverUrl: string | null }> {
    if (!this.book) throw new Error('No hay ningún libro abierto.');
    const metadata = await this.book.loaded.metadata;
    let coverUrl: string | null = null;
    try {
      coverUrl = await this.book.coverUrl();
    } catch {
      coverUrl = null;
    }
    return { title: metadata.title, author: metadata.creator, coverUrl };
  }

  // ───────────────────────── Apariencia ─────────────────────────

  setDarkMode(isDark: boolean): void {
    this.updateStyle({ isDark });
  }

  setFontFamily(fontFamily: string | null): void {
    this.updateStyle({ fontFamily });
    this.relayout();
  }

  setLineHeight(lineHeight: number | null): void {
    this.updateStyle({ lineHeight });
    this.relayout();
  }

  /** Ajusta el tamaño de fuente en caliente. */
  setFontSize(percent: number): void {
    this.rendition?.themes.fontSize(`${percent}%`);
  }

  /** Re-pagina el libro (con debounce, para que los botones +/- no lo disparen en cada toque). */
  relayout(delay = 120): void {
    clearTimeout(this.relayoutTimer);
    this.relayoutTimer = setTimeout(() => window.dispatchEvent(new Event('resize')), delay);
  }

  /** Re-maqueta tras cambiar el tamaño del contenedor. Espera la transición de header/footer (280 ms). */
  refreshLayout(): void {
    this.relayout(300);
  }

  private updateStyle(patch: Partial<ReaderStyle>): void {
    this.style = { ...this.style, ...patch };
    this.contents().forEach((c) => this.applyStyle(c));
  }

  /**
   * Inyecta o reemplaza un único <style> en el iframe de la página. Con el mismo id,
   * cada llamada REEMPLAZA el contenido en vez de acumular estilos compitiendo.
   */
  private applyStyle(content: ContentsLike): void {
    const doc = content?.document;
    if (!doc) return;

    let styleEl = doc.getElementById(THEME_STYLE_ID) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = doc.createElement('style');
      styleEl.id = THEME_STYLE_ID;
      doc.head?.appendChild(styleEl);
    }
    styleEl.textContent = buildThemeCss(this.style);
  }

  /** getContents() a veces devuelve un objeto y a veces un arreglo según la versión de epub.js. */
  private contents(): ContentsLike[] {
    const c: any = this.rendition?.getContents();
    return Array.isArray(c) ? c : c ? [c] : [];
  }
}

// ── Helpers ───────────────────────────────────────────────────────────

function isEpubJsError(message?: string): boolean {
  return !!message && (message.includes('pathString is undefined') || message.includes('indexOf'));
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('EPUB_TIMEOUT')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}