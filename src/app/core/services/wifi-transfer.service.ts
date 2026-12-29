import { Injectable, inject, signal } from '@angular/core';
import { Capacitor, CapacitorHttp, PluginListenerHandle } from '@capacitor/core';
import { HttpServer, type HttpRequestEvent } from '@cantoo/capacitor-http-server';

import { BackupService, type BackupEntry, type RestoreResult } from './backup.service';
import { BookService } from './book.service';
import { FolderService } from './folder.service';
import { FileImportService } from './file-import.service';
import { ReadingProgressService } from './reading-progress.service';
import { BookmarkService } from './book-mark.service';
import { HighlightService } from './highlight.service';

export type SendPhase = 'idle' | 'preparing' | 'waiting' | 'sending' | 'done' | 'error';
export type Progress = { done: number; total: number };

type TransferEntry = BackupEntry & { fileSize: number | null };
interface Ticket { app: 'epub-transfer'; v: 1; h: string; p: number; t: string }

const IDLE_MS = 5 * 60_000;

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function parseTicket(raw: string): Ticket | null {
  try {
    const t = JSON.parse(raw) as Ticket;
    const privateIp = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]+$/;
    return t.app === 'epub-transfer' && t.v === 1 && privateIp.test(t.h)
      && Number.isInteger(t.p) && /^[0-9a-f]{32}$/.test(t.t) ? t : null;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class WifiTransferService {
  private backup = inject(BackupService);
  private books = inject(BookService);
  private folders = inject(FolderService);
  private files = inject(FileImportService);
  private progressService = inject(ReadingProgressService);
  private bookmarks = inject(BookmarkService);
  private highlights = inject(HighlightService);

  readonly isSupported = Capacitor.isNativePlatform();
  readonly phase = signal<SendPhase>('idle');
  readonly ticket = signal<string | null>(null);
  readonly sent = signal<Progress | null>(null);
  readonly error = signal('');

  private listeners: PluginListenerHandle[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  // ── Emisor ──────────────────────────────────────────────────────────

  async startSending(): Promise<void> {
    await this.stopSending();
    this.phase.set('preparing');
    try {
      const books = await this.books.getAllBooks();
      if (books.length === 0) throw new Error('Tu biblioteca está vacía.');

      const folderNames = new Map((await this.folders.getAll()).map((f) => [f.id, f.name]));
      const manifest: TransferEntry[] = [];
      const paths = new Map<string, string>(); // ruta pedida -> archivo del libro

      for (const book of books) {
        const id = book.id!;
        const [progress, marks, highlights] = await Promise.all([
          this.progressService.getProgress(id),
          this.bookmarks.getBookmarksForBook(id),
          this.highlights.getHighlightsForBook(id),
        ]);
        const file = `books/${id}`;
        paths.set(file, book.filePath);
        manifest.push({
          file,
          title: book.title,
          fileSize: book.fileSize ?? null,
          gutenbergId: book.gutenbergId ?? null,
          folderName: book.folderId != null ? folderNames.get(book.folderId) ?? null : null,
          finished: !!book.finishedAt,
          progress: progress ? { cfi: progress.cfi, percentage: progress.percentage } : null,
          bookmarks: marks.map((b) => ({ cfi: b.cfi, createdAt: b.createdAt })),
          highlights: highlights.map((h) => ({
            cfiRange: h.cfiRange, text: h.text, color: h.color, createdAt: h.createdAt,
          })),
        });
      }

      const token = Array.from(crypto.getRandomValues(new Uint8Array(16)),
        (b) => b.toString(16).padStart(2, '0')).join('');
      const served = new Set<string>();

      this.listeners.push(await HttpServer.addListener('request', (req) =>
        void this.handle(req, token, manifest, paths, served)));
      this.listeners.push(await HttpServer.addListener('server-error', (e) => {
        if (e.fatal) void this.fail(e.message);
      }));

      const { localIp, port } = await HttpServer.start({
        android: {
          notificationTitle: 'Transferencia de biblioteca',
          notificationText: 'Compartiendo libros por WiFi…',
          channelId: 'library_transfer',
          channelName: 'Transferencia de biblioteca',
        },
      });
      if (!localIp) throw new Error('No hay red WiFi. Conéctate o activa la zona WiFi.');

      const ticket: Ticket = { app: 'epub-transfer', v: 1, h: localIp, p: port, t: token };
      this.ticket.set(JSON.stringify(ticket));
      this.phase.set('waiting');
      this.restartTimer();
    } catch (err) {
      await this.fail(err instanceof Error ? err.message : String(err));
    }
  }

  async stopSending(): Promise<void> {
    await this.close();
    this.phase.set('idle');
    this.sent.set(null);
    this.error.set('');
  }

  private async handle(
    req: HttpRequestEvent,
    token: string,
    manifest: TransferEntry[],
    paths: Map<string, string>,
    served: Set<string>,
  ): Promise<void> {
    const reply = (status: number, type?: string, body?: { bodyText?: string; bodyBase64?: string }) =>
      HttpServer.respond({
        requestId: req.requestId,
        status,
        headers: type ? { 'content-type': type, 'cache-control': 'no-store' } : {},
        ...body,
      });

    try {
      const prefix = `/${token}/`;
      if (req.method !== 'GET' || !req.path.startsWith(prefix)) return await reply(404);
      const route = req.path.slice(prefix.length);
      this.restartTimer();

      if (route === 'manifest') {
        this.phase.set('sending');
        this.ticket.set(null);
        this.sent.set({ done: 0, total: manifest.length });
        return await reply(200, 'application/json', { bodyText: JSON.stringify(manifest) });
      }
      if (route === 'done') {
        await reply(200);
        this.phase.set('done');
        // Margen para que la respuesta salga antes de apagar el servidor
        this.restartTimer(2_000);
        return;
      }

      const filePath = paths.get(route);
      if (!filePath) return await reply(404);

      // Un libro a la vez en memoria
      const bytes = await this.files.readEpubBytes(filePath);
      await reply(200, 'application/epub+zip', { bodyBase64: toBase64(new Uint8Array(bytes)) });
      served.add(route);
      this.sent.set({ done: served.size, total: manifest.length });
    } catch (err) {
      console.error('Error al servir', req.path, err);
      await reply(500).catch(() => undefined);
    }
  }

  private restartTimer(ms = IDLE_MS): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (this.phase() === 'done') void this.close();
      else void this.fail('Se agotó el tiempo de espera. Genera un código nuevo.');
    }, ms);
  }

  private async fail(message: string): Promise<void> {
    await this.close();
    this.error.set(message);
    this.phase.set('error');
  }

  private async close(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.ticket.set(null);
    await Promise.all(this.listeners.splice(0).map((l) => l.remove().catch(() => undefined)));
    if (this.isSupported) await HttpServer.stop().catch(() => undefined);
  }

  // ── Receptor ────────────────────────────────────────────────────────

  async receive(raw: string, onProgress: (p: Progress) => void): Promise<RestoreResult> {
    const ticket = parseTicket(raw);
    if (!ticket) throw new Error('Ese QR no es de transferencia de biblioteca.');
    const base = `http://${ticket.h}:${ticket.p}/${ticket.t}`;

    const manifestData = await this.get(`${base}/manifest`, 'text');
    const manifest = (typeof manifestData === 'string'
      ? JSON.parse(manifestData) : manifestData) as TransferEntry[];

    // Lo que ya está en este celular no se vuelve a descargar (permite reintentar)
    const local = await this.books.getAllBooks();
    const ownedKeys = new Set(local.map((b) => `${b.title}|${b.fileSize ?? null}`));
    const ownedGutenberg = await this.books.getGutenbergIds();
    const folderIds = new Map((await this.folders.getAll()).map((f) => [f.name, f.id!]));

    const result: RestoreResult = { imported: 0, skipped: 0, failed: 0 };
    let done = 0;
    onProgress({ done, total: manifest.length });

    for (const entry of manifest) {
      if ((entry.gutenbergId && ownedGutenberg.has(entry.gutenbergId))
        || ownedKeys.has(`${entry.title}|${entry.fileSize}`)) {
        result.skipped++;
      } else {
        // Si se cae la conexión, get() lanza y se detiene toda la transferencia
        const base64 = await this.get(`${base}/${entry.file}`, 'blob') as string;
        try {
          const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
          const epub = new File([bytes], `${entry.title}.epub`, { type: 'application/epub+zip' });
          const imported = await this.files.importEpubFile(
            epub,
            entry.gutenbergId ? { gutenbergId: entry.gutenbergId } : undefined,
          );
          // Igual que en BackupService: ajusta según lo que devuelva importEpubFile
          await this.backup.restoreBookData((imported as any).id as number, entry, folderIds);
          result.imported++;
        } catch (err) {
          console.error(`Error importando "${entry.title}":`, err);
          result.failed++;
        }
      }
      onProgress({ done: ++done, total: manifest.length });
    }

    await this.get(`${base}/done`, 'text').catch(() => undefined);
    return result;
  }

  private async get(url: string, responseType: 'text' | 'blob'): Promise<unknown> {
    let res;
    try {
      res = await CapacitorHttp.get({ url, responseType, connectTimeout: 8_000, readTimeout: 60_000 });
    } catch {
      throw new Error('Se perdió la conexión. Revisa que ambos estén en el mismo WiFi, genera un código nuevo en el otro celular y escanéalo.');
    }
    if (res.status !== 200) throw new Error(`El otro celular respondió con error (${res.status}).`);
    return res.data;
  }
}