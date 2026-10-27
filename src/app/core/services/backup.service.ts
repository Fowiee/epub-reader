import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  ZipWriter, ZipReader, BlobReader, BlobWriter, Uint8ArrayReader,
  TextReader, TextWriter, configure, type FileEntry,
} from '@zip.js/zip.js';

import { BookService } from './book.service';
import { FolderService } from './folder.service';
import { FileImportService } from './file-import.service';
import { ReadingProgressService } from './reading-progress.service';
import { BookmarkService } from './book-mark.service';
import { HighlightService } from './highlight.service';

// Sin web workers: evita problemas de CSP/rutas dentro del WebView de Capacitor.
configure({ useWebWorkers: false });

const BACKUP_VERSION = 1;
const FLUSH_BYTES = 1024 * 1024; // se escribe a disco en bloques de ~1 MB

interface BackupEntry {
  file: string;                 // ruta dentro del zip: books/<id>.epub
  title: string;
  gutenbergId?: number | null;
  folderName: string | null;
  finished: boolean;
  progress: { cfi: string; percentage: number } | null;
  bookmarks: { cfi: string; createdAt: number }[];
  highlights: { cfiRange: string; text: string; color: string; createdAt: number }[];
}

interface BackupManifest {
  version: number;
  exportedAt: number;
  books: BackupEntry[];
}

export interface RestoreResult {
  imported: number;
  skipped: number;
  failed: number;
}

type ProgressFn = (done: number, total: number) => void;

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    bin += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(bin);
}

@Injectable({ providedIn: 'root' })
export class BackupService {
  private bookService = inject(BookService);
  private folderService = inject(FolderService);
  private fileImport = inject(FileImportService);
  private progressService = inject(ReadingProgressService);
  private bookmarkService = inject(BookmarkService);
  private highlightService = inject(HighlightService);

  // ── Exportar ────────────────────────────────────────────────────────

  async exportLibrary(onProgress?: ProgressFn): Promise<void> {
    const [books, folders] = await Promise.all([
      this.bookService.getAllBooks(),
      this.folderService.getAll(),
    ]);
    if (books.length === 0) throw new Error('BIBLIOTECA_VACIA');

    const folderNames = new Map(folders.map((f) => [f.id, f.name]));
    const fileName = `respaldo-biblioteca-${new Date().toISOString().slice(0, 10)}.zip`;
    const native = Capacitor.isNativePlatform();

    // En móvil el zip se escribe directo a disco; en web (desarrollo) se junta en memoria.
    const webChunks: Uint8Array[] = [];
    const stream = native
      ? this.createDiskStream(fileName)
      : new WritableStream<Uint8Array>({ write: (c) => { webChunks.push(c.slice()); } });

    // level 0 = sin compresión: los EPUB ya vienen comprimidos y así ahorramos CPU y batería.
    const writer = new ZipWriter(stream, { level: 0 });
    const entries: BackupEntry[] = [];

    try {
      let done = 0;
      for (const book of books) {
        const file = `books/${book.id}.epub`;

        // Un solo libro en memoria a la vez.
        const bytes = await this.fileImport.readEpubBytes(book.filePath);
        await writer.add(file, new Uint8ArrayReader(new Uint8Array(bytes)));
        
        const [progress, bookmarks, highlights] = await Promise.all([
          this.progressService.getProgress(book.id!),
          this.bookmarkService.getBookmarksForBook(book.id!),
          this.highlightService.getHighlightsForBook(book.id!),
        ]);

        entries.push({
          file,
          title: book.title,
          gutenbergId: (book as any).gutenbergId ?? null,
          folderName: book.folderId != null ? folderNames.get(book.folderId) ?? null : null,
          finished: !!book.finishedAt,
          progress: progress ? { cfi: progress.cfi, percentage: progress.percentage } : null,
          bookmarks: bookmarks.map((b) => ({ cfi: b.cfi, createdAt: b.createdAt })),
          highlights: highlights.map((h) => ({
            cfiRange: h.cfiRange, text: h.text, color: h.color, createdAt: h.createdAt,
          })),
        });
        onProgress?.(++done, books.length);
      }

      const manifest: BackupManifest = { version: BACKUP_VERSION, exportedAt: Date.now(), books: entries };
      await writer.add('manifest.json', new TextReader(JSON.stringify(manifest)));
      await writer.close();
    } catch (err) {
      if (native) Filesystem.deleteFile({ path: fileName, directory: Directory.Cache }).catch(() => { });
      throw err;
    }

    if (native) {
      const { uri } = await Filesystem.getUri({ path: fileName, directory: Directory.Cache });
      // Se comparte por URI: el archivo nunca vuelve a cargarse en memoria.
      await Share.share({ title: 'Respaldo de biblioteca', url: uri, dialogTitle: 'Guardar respaldo' });
      Filesystem.deleteFile({ path: fileName, directory: Directory.Cache }).catch(() => { });
    } else {
      const blob = new Blob(webChunks as BlobPart[], { type: 'application/zip' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(a.href);
    }
  }

  /** Stream que va agregando el zip al archivo en disco por bloques. */
  private createDiskStream(fileName: string): WritableStream<Uint8Array> {
    let buffer: Uint8Array[] = [];
    let size = 0;
    let started = false;

    const flush = async () => {
      if (size === 0) return;
      const merged = new Uint8Array(size);
      let offset = 0;
      for (const c of buffer) { merged.set(c, offset); offset += c.length; }
      buffer = [];
      size = 0;

      const data = toBase64(merged);
      if (!started) {
        await Filesystem.writeFile({ path: fileName, data, directory: Directory.Cache });
        started = true;
      } else {
        await Filesystem.appendFile({ path: fileName, data, directory: Directory.Cache });
      }
    };

    return new WritableStream<Uint8Array>({
      async write(chunk) {
        buffer.push(chunk.slice());
        size += chunk.length;
        if (size >= FLUSH_BYTES) await flush(); // el stream espera: hay contrapresión
      },
      async close() {
        await flush();
      },
    });
  }

  // ── Restaurar ───────────────────────────────────────────────────────

  async restoreLibrary(zipFile: File, onProgress?: ProgressFn): Promise<RestoreResult> {
    // BlobReader lee por rangos del archivo: no carga el zip completo.
    const reader = new ZipReader(new BlobReader(zipFile));
    try {
      const all = await reader.getEntries();
      const files = new Map(
        all.filter((e): e is FileEntry => !e.directory).map((e) => [e.filename, e]),
      );

      const manifestEntry = files.get('manifest.json');
      if (!manifestEntry) throw new Error('RESPALDO_INVALIDO');

      let manifest: BackupManifest;
      try {
        manifest = JSON.parse(await manifestEntry.getData(new TextWriter())) as BackupManifest;
      } catch {
        throw new Error('RESPALDO_INVALIDO');
      }
      if (!manifest.books || manifest.version > BACKUP_VERSION) throw new Error('RESPALDO_INVALIDO');

      const ownedGutenberg = await this.bookService.getGutenbergIds();
      const folderIds = new Map((await this.folderService.getAll()).map((f) => [f.name, f.id]));
      const result: RestoreResult = { imported: 0, skipped: 0, failed: 0 };

      let done = 0;
      for (const entry of manifest.books) {
        try {
          // Evita duplicar libros de la tienda que ya tienes en este teléfono.
          if (entry.gutenbergId && ownedGutenberg.has(entry.gutenbergId)) {
            result.skipped++;
            continue;
          }

          const epubEntry = files.get(entry.file);
          if (!epubEntry) throw new Error('EPUB_FALTANTE');

          // Se extrae un libro a la vez.
          const blob = await epubEntry.getData(new BlobWriter('application/epub+zip'));
          const epub = new File([blob], `${entry.title}.epub`, { type: 'application/epub+zip' });

          const imported = await this.fileImport.importEpubFile(
            epub,
            entry.gutenbergId ? { gutenbergId: entry.gutenbergId } : undefined,
          );
          const newId = (imported as any).id as number; // ← ajusta según lo que devuelva importEpubFile

          await this.restoreBookData(newId, entry, folderIds);
          result.imported++;
        } catch (err) {
          console.error(`Error restaurando "${entry.title}":`, err);
          result.failed++;
        } finally {
          onProgress?.(++done, manifest.books.length);
        }
      }
      return result;
    } finally {
      await reader.close();
    }
  }

  /** Los CFI son válidos en cualquier teléfono porque el archivo EPUB es el mismo. */
  private async restoreBookData(
    bookId: number,
    entry: BackupEntry,
    folderIds: Map<string, number>,
  ): Promise<void> {
    if (entry.folderName) {
      let folderId = folderIds.get(entry.folderName);
      if (folderId === undefined) {
        folderId = await this.folderService.create(entry.folderName);
        folderIds.set(entry.folderName, folderId);
      }
      await this.folderService.moveBooks([bookId], folderId);
    }
    if (entry.progress) {
      await this.progressService.saveProgress({
        bookId,
        cfi: entry.progress.cfi,
        percentage: entry.progress.percentage,
        updatedAt: Date.now(),
      });
    }
    for (const b of entry.bookmarks) {
      await this.bookmarkService.addBookmark({ bookId, cfi: b.cfi, createdAt: b.createdAt });
    }
    for (const h of entry.highlights) {
      await this.highlightService.addHighlight({ bookId, ...h });
    }
    if (entry.finished) await this.bookService.markAsFinished(bookId);
  }
}