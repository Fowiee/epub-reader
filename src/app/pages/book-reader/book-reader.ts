import {
  ChangeDetectionStrategy, Component, ElementRef, OnDestroy, OnInit, ViewChild,
  effect, inject, signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { NavItem } from 'epubjs';
import { App } from '@capacitor/app';
import type { PluginListenerHandle } from '@capacitor/core';

import { EpubReaderService } from '../../core/services/epub-reader.service';
import { BookService } from '../../core/services/book.service';
import { FileImportService } from '../../core/services/file-import.service';
import { ReadingProgressService } from '../../core/services/reading-progress.service';
import { ThemeService } from '../../core/services/theme.service';
import { PageTitleService } from '../../core/services/page-title.service';
import { ScreenAwakeService } from '../../core/services/screen-awake.service';
import { Bookmark } from '../../core/models/database.model';
import { ReaderTocDrawer } from './reader-toc-drawer/reader-toc-drawer';
import { ReaderSettingsDrawer } from './reader-settings-drawer/reader-settings-drawer';
import { ReaderHighlights } from './reader-highlights/reader-highlights';
import { HighlightBar } from './reader-highlights/highlight-bar';
import { ReaderProgress } from './reader-progress/reader-progress';
import { ReaderPreferences } from './reader-preferences/reader-preferences';
import { ReaderPosition } from './reader-position/reader-position';
import { ReaderBookmarks } from './reader-bookmarks/reader-bookmarks';
import { ReaderStatus } from './reader-status/reader-status';
import { PaletteService } from '../../core/services/palette.service';

const OPEN_ERRORS: Record<string, string> = {
  EPUB_CORRUPTO: 'Este archivo EPUB está dañado o tiene un formato no compatible.',
  EPUB_TIMEOUT: 'El libro tardó demasiado en abrir. Prueba de nuevo.',
};
const DEFAULT_OPEN_ERROR = 'No se pudo abrir este libro. El archivo podría estar dañado.';

@Component({
  selector: 'app-book-reader',
  standalone: true,
  imports: [ReaderStatus, HighlightBar, ReaderTocDrawer, ReaderSettingsDrawer],
  // una instancia de cada uno por lector abierto
  providers: [ReaderHighlights, ReaderProgress, ReaderPreferences, ReaderPosition, ReaderBookmarks],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './book-reader.html',
  styleUrl: './book-reader.css',
})
export class BookReader implements OnInit, OnDestroy {
  // static: se lee en ngOnInit
  @ViewChild('readerContainer', { static: true }) readerContainer!: ElementRef<HTMLElement>;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly epubReader = inject(EpubReaderService);
  private readonly themeService = inject(ThemeService);
  private readonly pageTitle = inject(PageTitleService);
  private readonly screenAwake = inject(ScreenAwakeService);
  private readonly bookService = inject(BookService);
  private readonly fileImport = inject(FileImportService);
  private readonly readingProgress = inject(ReadingProgressService);
  private readonly palette = inject(PaletteService);

  protected readonly highlights = inject(ReaderHighlights);
  protected readonly prefs = inject(ReaderPreferences);
  protected readonly position = inject(ReaderPosition);
  protected readonly bookmarks = inject(ReaderBookmarks);
  private readonly progress = inject(ReaderProgress);

  protected readonly toc = signal<NavItem[]>([]);
  protected readonly finished = signal(false);
  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly isTocOpen = signal(false);
  protected readonly isSettingsOpen = signal(false);

  private bookId!: number;
  private destroyed = false;
  private appStateListener?: PluginListenerHandle;

  constructor() {
    this.pageTitle.enableBack();

    effect(() => {
      const marked = this.bookmarks.isCurrentPageMarked();
      this.pageTitle.setActions([
        {
          icon: marked ? 'pi-bookmark-fill' : 'pi-bookmark',
          label: marked ? 'Quitar marcador' : 'Marcar página',
          active: marked,
          onClick: () => this.bookmarks.toggle(),
        },
        { icon: 'pi-list', label: 'Índice y marcadores', onClick: () => this.isTocOpen.set(true) },
        { icon: 'pi-cog', label: 'Ajustes de lectura', onClick: () => this.isSettingsOpen.set(true) },
      ]);
    });

    effect(() => {
      this.pageTitle.setFooter({
        percentage: this.position.percentage(),
        onPrev: () => this.position.prev(),
        onNext: () => this.position.next(),
        isCarouselOpen: this.position.carouselOpen(),
        onToggleCarousel: () => this.position.toggleCarousel(),
        pageCfis: this.position.pageCfis(),
        currentPageIndex: this.position.pageIndex(),
        bookmarkedIndices: this.bookmarks.pageIndices(),
        onPageSelected: (index: number) => this.position.goToPage(index),
      });
    });

    effect(() => {
      this.palette.palette(); // al cambiar de paleta, repinta el libro con las variables nuevas
      this.epubReader.setDarkMode(this.themeService.isDark());
    });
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
    this.position.attach(this.readerContainer.nativeElement);

    this.screenAwake.enable();
    this.listenForBackground();
    await this.openBook();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.appStateListener?.remove();
    this.screenAwake.disable();
    this.epubReader.destroy(); // ReaderProgress y ReaderPreferences hacen su último guardado en su ngOnDestroy
    this.pageTitle.clear();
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
      this.finished.set(!!book.finishedAt);
      this.pageTitle.setTitle(book.title);

      const [bytes, saved] = await Promise.all([
        this.fileImport.readEpubBytes(book.filePath),
        this.readingProgress.getProgress(this.bookId),
        this.bookmarks.load(this.bookId),
        this.prefs.load(),
      ]);

      const savedPercentage = saved?.percentage ?? 0;
      this.position.restore(savedPercentage);
      this.progress.init(this.bookId, savedPercentage, () => this.finished.set(true));

      await this.epubReader.open(bytes, this.readerContainer.nativeElement, saved?.cfi);

      this.epubReader.setDarkMode(this.themeService.isDark());
      this.prefs.applyToReader();

      await this.highlights.load(this.bookId);
      this.bindReaderEvents();
      this.toc.set(await this.epubReader.getToc());
      this.buildPages();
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
    this.epubReader.onLocationChanged((location) => {
      this.highlights.reset();
      this.position.update(location);
      this.progress.schedule(location);
    });
  }

  /** Costoso: corre en segundo plano y no bloquea la apertura. */
  private buildPages(): void {
    this.position
      .buildPages()
      .then(() => this.progress.markLocationsReady())
      .catch((err) => console.error('Error generando páginas:', err));
  }

  // ── Interacción ─────────────────────────────────────────────────────

  /** Un toque en el texto solo cierra la barra de subrayado si está abierta. */
  protected onReaderTap(): void {
    if (this.highlights.justTapped()) return;
    if (this.highlights.barVisible()) this.highlights.close();
  }

  protected async goToTocItem(item: NavItem): Promise<void> {
    await this.position.goTo(item.href);
    this.isTocOpen.set(false);
  }

  protected async goToBookmark(bookmark: Bookmark): Promise<void> {
    await this.position.goTo(bookmark.cfi);
    this.isTocOpen.set(false);
  }

  protected goBack(): void {
    this.router.navigate(['/home']);
  }

  protected async onFinishedChange(value: boolean): Promise<void> {
    try {
      if (value) await this.bookService.markAsFinished(this.bookId);
      else await this.bookService.markAsUnfinished(this.bookId);
      this.finished.set(value);
    } catch (err) {
      console.error('Error actualizando estado de terminado:', err);
    }
  }
}