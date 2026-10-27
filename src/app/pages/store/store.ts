import { Component, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { StoreService } from '../../core/services/store.service';
import { StoreBook } from '../../core/models/store.model';
import { BookService } from '../../core/services/book.service';
import { FileImportService } from '../../core/services/file-import.service';
import { PageTitleService } from '../../core/services/page-title.service';

const TOPICS = [
  { value: null, label: 'Todo' },
  { value: 'horror', label: 'Terror' },
  { value: 'science fiction', label: 'Ciencia ficción' },
  { value: 'adventure', label: 'Aventura' },
  { value: 'mystery', label: 'Misterio' },
  { value: 'fantasy', label: 'Fantasía' },
  { value: 'romance', label: 'Romance' },
  { value: 'philosophy', label: 'Filosofía' },
] as const;

const LANGS = [
  { value: null, label: 'Todos' },
  { value: 'es', label: 'Español' },
  { value: 'en', label: 'Inglés' },
] as const;

@Component({
  selector: 'app-store',
  standalone: true,
  templateUrl: './store.html',
})
export class Store implements OnInit, OnDestroy {
  private router = inject(Router);
  private storeService = inject(StoreService);
  private bookService = inject(BookService);
  private fileImport = inject(FileImportService);
  private pageTitle = inject(PageTitleService);

  readonly topics = TOPICS;
  readonly langs = LANGS;

  query = signal('');
  topic = signal<string | null>(null);
  lang = signal<string | null>(null);

  results = signal<StoreBook[]>([]);
  next = signal<string | null>(null);
  total = signal(0);
  loading = signal(false);
  error = signal<string | null>(null);

  downloading = signal<ReadonlySet<number>>(new Set());
  owned = signal<ReadonlySet<number>>(new Set());

  private requestId = 0; // descarta respuestas viejas si el usuario busca otra cosa

  async ngOnInit(): Promise<void> {
    this.pageTitle.setTitle('Tienda');
    this.pageTitle.enableBack();
    this.owned.set(await this.bookService.getGutenbergIds());
    await this.search();
  }

  ngOnDestroy(): void {
    this.pageTitle.clear();
  }

  goBack(): void {
    this.router.navigate(['/home']);
  }

  setTopic(v: string | null): void { this.topic.set(v); this.search(); }
  setLang(v: string | null): void { this.lang.set(v); this.search(); }

  async search(): Promise<void> {
    const id = ++this.requestId;
    this.loading.set(true);
    this.error.set(null);
    this.results.set([]);
    this.next.set(null);
    this.total.set(0);
    try {
      const page = await this.storeService.search(this.query().trim(), {
        topic: this.topic() ?? undefined,
        languages: this.lang() ?? undefined,
      });
      if (id !== this.requestId) return;
      this.results.set(page.books);
      this.next.set(page.next);
      this.total.set(page.total);
    } catch (err) {
      if (id !== this.requestId) return;
      console.error(err);
      this.error.set('No se pudo conectar con el catálogo. Intenta de nuevo en un rato.');
    } finally {
      if (id === this.requestId) this.loading.set(false);
    }
  }

  async loadMore(): Promise<void> {
    const url = this.next();
    if (!url || this.loading()) return;
    const id = this.requestId;
    this.loading.set(true);
    try {
      const page = await this.storeService.fetchPage(url);
      if (id !== this.requestId) return;
      this.results.update((r) => [...r, ...page.books]);
      this.next.set(page.next);
    } catch (err) {
      console.error(err);
      this.error.set('No se pudieron cargar más resultados.');
    } finally {
      this.loading.set(false);
    }
  }

  async download(book: StoreBook): Promise<void> {
    if (this.downloading().has(book.id) || this.owned().has(book.id)) return;
    this.downloading.update((s) => new Set(s).add(book.id));
    this.error.set(null);
    try {
      const file = await this.storeService.downloadEpub(book);
      await this.fileImport.importEpubFile(file, { gutenbergId: book.id });
      this.owned.update((s) => new Set(s).add(book.id));
    } catch (err) {
      console.error(err);
      this.error.set(`No se pudo descargar "${book.title}".`);
    } finally {
      this.downloading.update((s) => {
        const n = new Set(s);
        n.delete(book.id);
        return n;
      });
    }
  }
}