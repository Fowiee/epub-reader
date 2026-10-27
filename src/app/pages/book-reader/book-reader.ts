import {
  Component, OnInit, OnDestroy, ElementRef, ViewChild,
  signal, computed, effect, inject, NgZone,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { NavItem } from 'epubjs';
import { App } from '@capacitor/app';
import type { PluginListenerHandle } from '@capacitor/core';

import { EpubReaderService, ReaderLocation, READER_FONTS } from '../../core/services/epub-reader.service';
import { BookService } from '../../core/services/book.service';
import { FileImportService } from '../../core/services/file-import.service';
import { ReadingProgressService } from '../../core/services/reading-progress.service';
import { BookmarkService } from '../../core/services/book-mark.service';
import { ThemeService } from '../../core/services/theme.service';
import { PageTitleService } from '../../core/services/page-title.service';
import { ImmersiveService } from '../../core/services/immersive.service';
import { SettingsService, DEFAULT_READER_SETTINGS } from '../../core/services/settings.service';
import { ScreenAwakeService } from '../../core/services/screen-awake.service';
import { EpubPageThumbnailsService } from '../../core/services/epub-page-thumbnails.service';
import { ReaderTocDrawer } from './reader-toc-drawer/reader-toc-drawer';
import { ReaderSettingsDrawer } from './reader-settings-drawer/reader-settings-drawer';
import { ReaderHighlights } from './reader-highlights/reader-highlights';
import { ReaderProgress } from './reader-progress/reader-progress';
import { Book, Bookmark } from '../../core/models/database.model';

const OPEN_ERRORS: Record<string, string> = {
  EPUB_CORRUPTO: 'Este archivo EPUB está dañado o tiene un formato no compatible.',
  EPUB_TIMEOUT: 'El libro tardó demasiado en abrir. Prueba de nuevo.',
};
const DEFAULT_OPEN_ERROR = 'No se pudo abrir este libro. El archivo podría estar dañado.';

const fontCss = (id: string) => READER_FONTS.find((f) => f.id === id)?.css ?? null;

@Component({
  selector: 'app-book-reader',
  standalone: true,
  imports: [ButtonModule, ReaderTocDrawer, ReaderSettingsDrawer],
  providers: [ReaderHighlights, ReaderProgress], // una instancia por lector abierto
  templateUrl: './book-reader.html',
  styleUrl: './book-reader.css',
})
export class BookReader implements OnInit, OnDestroy {
  @ViewChild('readerContainer', { static: true }) readerContainer!: ElementRef<HTMLElement>;

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private zone = inject(NgZone);
  private epubReader = inject(EpubReaderService);
  private thumbnails = inject(EpubPageThumbnailsService);
  private themeService = inject(ThemeService);
  private pageTitleService = inject(PageTitleService);
  private immersive = inject(ImmersiveService);
  private screenAwake = inject(ScreenAwakeService);
  private settingsService = inject(SettingsService);
  private bookService = inject(BookService);
  private fileImportService = inject(FileImportService);
  private readingProgressService = inject(ReadingProgressService);
  private bookmarkService = inject(BookmarkService);

  readonly highlights = inject(ReaderHighlights);
  private progress = inject(ReaderProgress);

  // Libro
  book = signal<Book | null>(null);
  finished = signal(false);
  toc = signal<NavItem[]>([]);
  bookmarks = signal<Bookmark[]>([]);
  isLoading = signal(true);
  errorMessage = signal<string | null>(null);

  // Posición
  progressPercentage = signal(0);
  currentCfi = signal<string | null>(null);
  pageCfis = signal<string[]>([]);
  currentPageIndex = signal(-1);

  // UI
  isTocOpen = signal(false);
  isSettingsOpen = signal(false);
  isCarouselOpen = signal(false);

  // Ajustes de lectura (persistidos en SQLite)
  fontSize = signal(DEFAULT_READER_SETTINGS.fontSize);
  fontId = signal(DEFAULT_READER_SETTINGS.fontId);
  lineHeight = signal(DEFAULT_READER_SETTINGS.lineHeight);
  margin = signal(DEFAULT_READER_SETTINGS.margin);

  isCurrentPageBookmarked = computed(() => {
    const cfi = this.currentCfi();
    return !!cfi && this.bookmarks().some((b) => b.cfi === cfi);
  });

  bookmarkedPageIndices = computed(() => {
    // Depende de pageCfis: se recalcula cuando terminan de generarse las locations.
    if (this.pageCfis().length === 0) return [];
    const indices = new Set<number>();
    for (const b of this.bookmarks()) {
      const i = this.thumbnails.getLocationIndexForCfi(b.cfi);
      if (i >= 0) indices.add(i);
    }
    return [...indices];
  });

  private bookId!: number;
  private destroyed = false;
  private appStateListener?: PluginListenerHandle;
  private saveSettingsTimeout?: ReturnType<typeof setTimeout>;

  constructor() {
    this.pageTitleService.enableBack();

    effect(() => {
      const marked = this.isCurrentPageBookmarked();
      this.pageTitleService.setActions([
        {
          icon: marked ? 'pi-bookmark-fill' : 'pi-bookmark',
          label: marked ? 'Quitar marcador' : 'Marcar página',
          active: marked,
          onClick: () => this.toggleBookmark(),
        },
        { icon: 'pi-list', label: 'Índice y marcadores', onClick: () => this.isTocOpen.set(true) },
        { icon: 'pi-cog', label: 'Ajustes de lectura', onClick: () => this.isSettingsOpen.set(true) },
      ]);
    });

    effect(() => {
      this.pageTitleService.setFooter({
        percentage: this.progressPercentage(),
        onPrev: () => this.prev(),
        onNext: () => this.next(),
        isCarouselOpen: this.isCarouselOpen(),
        onToggleCarousel: () => this.toggleCarousel(),
        pageCfis: this.pageCfis(),
        currentPageIndex: this.currentPageIndex(),
        bookmarkedIndices: this.bookmarkedPageIndices(),
        onPageSelected: (index: number) => this.goToPage(index),
      });
    });

    effect(() => this.epubReader.setDarkMode(this.themeService.isDark()));
  }

  // ── Ciclo de vida ───────────────────────────────────────────────────

  async ngOnInit(): Promise<void> {
    const idParam = this.route.snapshot.paramMap.get('id');
    const id = idParam ? Number(idParam) : NaN;

    if (!idParam || Number.isNaN(id)) {
      this.errorMessage.set('Libro no válido.');
      this.isLoading.set(false);
      return;
    }
    this.bookId = id;

    this.screenAwake.enable();
    this.listenForBackground();
    await this.openBook();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.appStateListener?.remove();
    this.immersive.set(false);
    this.screenAwake.disable();
    this.epubReader.destroy();      // ReaderProgress hace su último guardado en su propio ngOnDestroy
    this.pageTitleService.clear();
  }

  /** Si la app pasa a segundo plano (Android puede cerrarla), guarda ya. */
  private async listenForBackground(): Promise<void> {
    const handle = await App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) this.progress.flush();
    });
    // Si el lector se cerró mientras esperábamos, el handle quedaría huérfano.
    if (this.destroyed) handle.remove();
    else this.appStateListener = handle;
  }

  // ── Apertura ────────────────────────────────────────────────────────

  private async openBook(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    try {
      const book = await this.bookService.getBookById(this.bookId);
      if (!book) {
        this.errorMessage.set('No se encontró el libro.');
        return;
      }
      this.book.set(book);
      this.finished.set(!!book.finishedAt);
      this.pageTitleService.setTitle(book.title);

      const [bytes, saved, bookmarks, settings] = await Promise.all([
        this.fileImportService.readEpubBytes(book.filePath),
        this.readingProgressService.getProgress(this.bookId),
        this.bookmarkService.getBookmarksForBook(this.bookId),
        this.settingsService.getReaderSettings(),
      ]);

      const savedPercentage = saved?.percentage ?? 0;
      this.zone.run(() => {
        this.bookmarks.set(bookmarks);
        this.fontSize.set(settings.fontSize);
        this.fontId.set(settings.fontId);
        this.lineHeight.set(settings.lineHeight);
        this.margin.set(settings.margin);
        if (savedPercentage) this.progressPercentage.set(Math.round(savedPercentage * 10) / 10);
      });
      this.progress.init(this.bookId, savedPercentage, () => this.finished.set(true));

      await this.epubReader.open(bytes, this.readerContainer.nativeElement, saved?.cfi);

      this.epubReader.setDarkMode(this.themeService.isDark());
      this.epubReader.setFontSize(settings.fontSize);
      this.epubReader.setFontFamily(fontCss(settings.fontId));
      this.epubReader.setLineHeight(settings.lineHeight);
      this.epubReader.relayout(); // el margen (padding del contenedor) ya está puesto

      await this.highlights.load(this.bookId);
      this.bindReaderEvents();
      this.toc.set(await this.epubReader.getToc());
      this.buildLocations();
    } catch (err) {
      console.error('Error al abrir el libro:', err);
      this.errorMessage.set(OPEN_ERRORS[(err as Error)?.message] ?? DEFAULT_OPEN_ERROR);
    } finally {
      this.isLoading.set(false);
    }
  }

  private bindReaderEvents(): void {
    this.epubReader.onTextSelected((sel) => this.highlights.select(sel));
    this.epubReader.onTap(() => this.onReaderTap());
    this.epubReader.onLocationChanged((location: ReaderLocation) => {
      this.highlights.reset();
      this.currentCfi.set(location.cfi);
      this.progressPercentage.set(location.percentage);
      this.currentPageIndex.set(this.thumbnails.getLocationIndexForCfi(location.cfi));
      this.progress.schedule(location);
    });
  }

  /** Costoso: corre en segundo plano y no bloquea la apertura. */
  private buildLocations(): void {
    this.epubReader.generateLocations().then(() => {
      this.zone.run(() => {
        this.progress.markLocationsReady();
        this.pageCfis.set(this.thumbnails.getPageCfis());
        const cfi = this.currentCfi();
        if (cfi) this.currentPageIndex.set(this.thumbnails.getLocationIndexForCfi(cfi));
      });
    });
  }

  // ── Navegación ──────────────────────────────────────────────────────

  next = () => this.epubReader.next();
  prev = () => this.epubReader.prev();

  toggleCarousel(): void {
    this.isCarouselOpen.update((v) => !v);
  }

  async goToPage(index: number): Promise<void> {
    const cfi = this.pageCfis()[index];
    if (cfi) await this.epubReader.goTo(cfi);
    this.isCarouselOpen.set(false);
  }

  async goToTocItem(item: NavItem): Promise<void> {
    await this.epubReader.goTo(item.href);
    this.isTocOpen.set(false);
  }

  async goToBookmark(bookmark: Bookmark): Promise<void> {
    await this.epubReader.goTo(bookmark.cfi);
    this.isTocOpen.set(false);
  }

  onReaderTap(): void {
    if (this.highlights.justTapped()) return;

    if (this.highlights.barVisible()) {
      this.highlights.close();
      return;
    }

    this.immersive.toggle();
    this.epubReader.refreshLayout();
  }

  goBack(): void {
    this.router.navigate(['/home']);
  }

  // ── Ajustes de lectura ──────────────────────────────────────────────

  onFontSizeChange(percent: number): void {
    this.fontSize.set(percent);
    this.epubReader.setFontSize(percent);
    this.persistSettings();
  }

  onFontIdChange(id: string): void {
    this.fontId.set(id);
    this.epubReader.setFontFamily(fontCss(id));
    this.persistSettings();
  }

  onLineHeightChange(value: number): void {
    this.lineHeight.set(value);
    this.epubReader.setLineHeight(value);
    this.persistSettings();
  }

  onMarginChange(px: number): void {
    this.margin.set(px);
    this.epubReader.relayout();
    this.persistSettings();
  }

  /** Guarda con debounce para no escribir en cada paso del slider. */
  private persistSettings(): void {
    clearTimeout(this.saveSettingsTimeout);
    this.saveSettingsTimeout = setTimeout(() => {
      this.settingsService
        .saveReaderSettings({
          fontSize: this.fontSize(),
          fontId: this.fontId(),
          lineHeight: this.lineHeight(),
          margin: this.margin(),
        })
        .catch((err) => console.error('Error guardando ajustes:', err));
    }, 400);
  }

  // ── Libro terminado y marcadores ────────────────────────────────────

  async onFinishedChange(value: boolean): Promise<void> {
    try {
      if (value) await this.bookService.markAsFinished(this.bookId);
      else await this.bookService.markAsUnfinished(this.bookId);
      this.finished.set(value);
    } catch (err) {
      console.error('Error actualizando estado de terminado:', err);
    }
  }

  async toggleBookmark(): Promise<void> {
    const cfi = this.currentCfi();
    if (!cfi) return;

    const existing = this.bookmarks().find((b) => b.cfi === cfi);
    if (existing?.id) {
      await this.bookmarkService.deleteBookmark(existing.id);
    } else {
      await this.bookmarkService.addBookmark({ bookId: this.bookId, cfi, createdAt: Date.now() });
    }
    this.bookmarks.set(await this.bookmarkService.getBookmarksForBook(this.bookId));
  }
}