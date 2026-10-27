import { Injectable, computed, inject, signal } from '@angular/core';
import { BookService } from '../../core/services/book.service';
import { FolderService } from '../../core/services/folder.service';
import { FileImportService } from '../../core/services/file-import.service';
import { Book, Folder } from '../../core/models/database.model';
import { BookWithCover } from './book-card/book-card';

export type BookFilter = 'all' | 'finished' | 'unread';

const CONTINUE_READING_LIMIT = 3;

@Injectable()
export class BooksStore {
  private readonly bookService = inject(BookService);
  private readonly folderService = inject(FolderService);
  private readonly fileImport = inject(FileImportService);

  // ── Estado ──
  readonly books = signal<BookWithCover[]>([]);
  readonly folders = signal<Folder[]>([]);
  readonly error = signal<string | null>(null);
  readonly searchTerm = signal('');
  readonly filter = signal<BookFilter>('all');
  readonly currentFolderId = signal<number | null>(null);
  readonly selectionMode = signal(false);
  readonly selectedIds = signal<Set<number>>(new Set());
  readonly moveTarget = signal<Folder | null>(null);

  readonly filters: { value: BookFilter; label: string }[] = [
    { value: 'all', label: 'Todos' },
    { value: 'unread', label: 'Por leer' },
    { value: 'finished', label: 'Terminados' },
  ];

  // ── Derivados ──
  readonly currentFolder = computed(
    () => this.folders().find((f) => f.id === this.currentFolderId()) ?? null
  );

  readonly isSearching = computed(() => !!this.searchTerm().trim());

  /** Con búsqueda o filtro activo ignoramos las carpetas y mostramos todo plano. */
  readonly isFlat = computed(() => this.isSearching() || this.filter() !== 'all');

  readonly isEmpty = computed(() => this.books().length === 0 && this.folders().length === 0);

  readonly visibleFolders = computed(() =>
    this.currentFolderId() === null && !this.isFlat() && !this.selectionMode()
      ? this.folders()
      : []
  );

  readonly continueReading = computed(() => {
    if (this.currentFolderId() !== null || this.isSearching() || this.selectionMode()) return [];
    return this.books()
      .filter((b) => !!b.lastReadAt && !b.finishedAt)
      .sort((a, b) => b.lastReadAt! - a.lastReadAt!)
      .slice(0, CONTINUE_READING_LIMIT);
  });

  readonly filteredBooks = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const filter = this.filter();
    const folderId = this.currentFolderId();
    const flat = this.isFlat();

    return this.books().filter((b) => {
      if (!flat && (b.folderId ?? null) !== folderId) return false;
      if (filter === 'finished' && !b.finishedAt) return false;
      if (filter === 'unread' && b.finishedAt) return false;
      if (!term) return true;
      return (
        b.title.toLowerCase().includes(term) ||
        (b.author?.toLowerCase().includes(term) ?? false)
      );
    });
  });

  /** En la raíz sin filtros mostramos el total real, no solo los sueltos. */
  readonly visibleCount = computed(() =>
    this.currentFolderId() === null && !this.isFlat()
      ? this.books().length
      : this.filteredBooks().length
  );

  /** Título de la sección de libros (null = sin título). */
  readonly gridTitle = computed(() => {
    if (this.currentFolder() || this.isFlat()) return null;
    return this.visibleFolders().length > 0 ? 'Sin carpeta' : 'Biblioteca';
  });

  /** Mensaje cuando no hay libros que mostrar (null = no aplica). */
  readonly emptyMessage = computed(() => {
    if (this.filteredBooks().length > 0) return null;
    if (this.currentFolder()) {
      return 'Esta carpeta está vacía. Toca «Seleccionar» en la biblioteca para mover libros aquí.';
    }
    if (this.visibleFolders().length > 0) return null;
    if (this.searchTerm()) return `No hay resultados para «${this.searchTerm()}».`;
    if (this.filter() === 'finished') return 'Aún no has terminado ningún libro.';
    return 'No tienes libros por leer.';
  });

  // ── Carga ──
  async load(): Promise<void> {
    try {
      await this.reload();
    } catch (err) {
      console.error('Error cargando libros', err);
      this.error.set('No se pudieron cargar los libros.');
    }
  }

  async loadBooks(): Promise<void> {
    const books = await this.bookService.getAllBooks();
    const withCovers = await Promise.all(
      books.map(async (book) => ({
        ...book,
        coverSrc: await this.fileImport.getCoverSrc(book.coverPath).catch(() => null),
      }))
    );
    this.books.set(withCovers);
  }

  async loadFolders(): Promise<void> {
    this.folders.set(await this.folderService.getAll());
  }

  reload(): Promise<unknown> {
    return Promise.all([this.loadBooks(), this.loadFolders()]);
  }

  // ── Libros ──
  async deleteBook(book: Book): Promise<void> {
    if (!book.id) return;
    await this.fileImport.deleteEpubFile(book.filePath);
    if (book.coverPath) await this.fileImport.deleteEpubFile(book.coverPath);
    await this.bookService.deleteBook(book.id);
    await this.reload();
  }

  async togglePin(book: BookWithCover): Promise<void> {
    if (!book.id) return;
    await this.bookService.togglePin(book.id, !book.isPinned);
    await this.loadBooks();
  }

  // ── Carpetas ──
  async createFolder(name: string): Promise<number | null> {
    try {
      const id = await this.folderService.create(name);
      await this.loadFolders();
      return id;
    } catch (err) {
      console.error('Error creando carpeta', err);
      this.error.set('No se pudo crear la carpeta (¿ya existe una con ese nombre?).');
      return null;
    }
  }

  async deleteFolder(folder: Folder): Promise<void> {
    await this.folderService.delete(folder.id);
    this.currentFolderId.set(null);
    await this.reload();
  }

  // ── Selección ──
  startSelection(target: Folder | null = null): void {
    this.selectedIds.set(new Set());
    this.moveTarget.set(target);
    this.selectionMode.set(true);
  }

  cancelSelection(): void {
    this.selectionMode.set(false);
    this.selectedIds.set(new Set());
    this.moveTarget.set(null);
  }

  toggleSelect(book: Book): void {
    const id = book.id;
    if (!id) return;
    this.selectedIds.update((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async moveSelectedTo(folderId: number | null): Promise<void> {
    try {
      await this.folderService.moveBooks([...this.selectedIds()], folderId);
      this.cancelSelection();
      await this.reload();
    } catch (err) {
      console.error('Error moviendo libros', err);
      this.error.set('No se pudieron mover los libros.');
    }
  }
}