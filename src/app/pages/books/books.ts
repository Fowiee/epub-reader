import {
  ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject, signal, viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { BookService } from '../../core/services/book.service';
import { PageTitleService } from '../../core/services/page-title.service';
import { Book, Folder } from '../../core/models/database.model';
import { AddBook } from './add-book/add-book';
import { BookGrid } from './book-list/book-grid';
import { LibraryToolbar } from './book-list/library-toolbar';
import { ContinueReading } from './carousel/continue-reading';
import { EmptyLibrary } from './empty-library';
import { FolderGrid } from './folders/folder-grid';
import { FolderHeader } from './folders/folder-header';
import { MoveDialog } from './folders/move-dialog';
import { NameFolderDialog } from './folders/name-folder-dialog';
import { SelectionBar } from './folders/selection-bar';
import { DialAction, SpeedDial } from './speed-dial';
import { BooksStore } from './book.store';

@Component({
  selector: 'app-books',
  standalone: true,
  imports: [
    AddBook, ContinueReading, LibraryToolbar, BookGrid, FolderHeader, FolderGrid,
    SelectionBar, NameFolderDialog, MoveDialog, SpeedDial, EmptyLibrary,
  ],
  providers: [BooksStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './books.html',
})
export class Books implements OnInit, OnDestroy {
  protected readonly store = inject(BooksStore);
  private readonly router = inject(Router);
  private readonly bookService = inject(BookService);
  private readonly pageTitle = inject(PageTitleService);

  protected readonly addBookRef = viewChild.required<AddBook>('addBook');

  protected readonly showNameDialog = signal(false);
  protected readonly showMoveDialog = signal(false);

  /** El primero queda más cerca del botón principal. */
  protected readonly dialActions: DialAction[] = [
    { icon: 'pi-plus', label: 'Agregar EPUB', run: () => this.addBookRef().triggerFilePicker() },
    { icon: 'pi-folder-plus', label: 'Nueva carpeta', run: () => this.openCreateFolder() },
    { icon: 'pi-check-square', label: 'Seleccionar', run: () => this.store.startSelection() },
  ];

  ngOnInit(): void {
    this.pageTitle.setTitle('Mi Biblioteca');
    this.store.load();
  }

  ngOnDestroy(): void {
    this.pageTitle.clear();
  }

  async openBook(book: Book): Promise<void> {
    if (book.id) await this.bookService.markAsOpened(book.id);
    this.router.navigate(['/reader', book.id]);
  }

  // ── Carpetas ──
  openCreateFolder(): void {
    this.store.error.set(null);
    this.showMoveDialog.set(false);
    this.showNameDialog.set(true);
  }

  async onFolderNamed(name: string): Promise<void> {
    const id = await this.store.createFolder(name);
    if (id === null) return;
    this.showNameDialog.set(false);

    // Si ya había libros seleccionados, los movemos de una vez
    if (this.store.selectionMode() && this.store.selectedIds().size > 0) {
      await this.store.moveSelectedTo(id);
      return;
    }
    // Si no, pasamos a modo selección con esta carpeta como destino
    const folder = this.store.folders().find((f) => f.id === id) ?? null;
    this.store.startSelection(folder);
  }

  async confirmDeleteFolder(folder: Folder): Promise<void> {
    if (!confirm(`¿Eliminar la carpeta "${folder.name}"? Los libros no se borran, vuelven a la biblioteca.`)) return;
    await this.store.deleteFolder(folder);
  }

  // ── Selección ──
  cancelSelection(): void {
    this.store.cancelSelection();
    this.showMoveDialog.set(false);
  }

  applyMove(): void {
    const target = this.store.moveTarget();
    if (target) {
      this.store.moveSelectedTo(target.id);
    } else {
      this.showMoveDialog.set(true);
    }
  }

  async moveTo(folderId: number | null): Promise<void> {
    await this.store.moveSelectedTo(folderId);
    this.showMoveDialog.set(false);
  }
}