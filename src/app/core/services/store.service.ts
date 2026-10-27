import { Injectable } from '@angular/core';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { StoreBook, StorePage } from '../models/store.model';


@Injectable({ providedIn: 'root' })
export class StoreService {
  private base = 'https://gutendex.com/books';

  search(query: string, opts: { topic?: string; languages?: string } = {}): Promise<StorePage> {
    const p = new URLSearchParams();
    if (query) p.set('search', query);
    if (opts.topic) p.set('topic', opts.topic);
    if (opts.languages) p.set('languages', opts.languages);
    return this.fetchPage(`${this.base}?${p}`);
  }

  async fetchPage(url: string): Promise<StorePage> {
    const data = await this.getJson(url);
    return {
      total: data.count,
      next: data.next,
      books: data.results
        .filter((r: any) => r.formats['application/epub+zip'])
        .map((r: any): StoreBook => ({
          id: r.id,
          title: r.title,
          authors: r.authors.map((a: any) => a.name),
          languages: r.languages,
          subjects: r.subjects,
          bookshelves: r.bookshelves,
          coverUrl: r.formats['image/jpeg'],
          epubUrl: r.formats['application/epub+zip'],
          downloads: r.download_count,
        })),
    };
  }

  async downloadEpub(book: StoreBook): Promise<File> {
    const name = `${book.title.replace(/[\\/:*?"<>|]/g, '')}.epub`;
    const type = 'application/epub+zip';

    if (Capacitor.isNativePlatform()) {
      const res = await CapacitorHttp.get({ url: book.epubUrl, responseType: 'blob' });
      if (res.status !== 200) throw new Error(`Descarga falló (${res.status})`);
      // En nativo, 'blob' devuelve el contenido en base64
      const bytes = Uint8Array.from(atob(res.data), (c) => c.charCodeAt(0));
      return new File([bytes], name, { type });
    }

    const res = await fetch(book.epubUrl);
    if (!res.ok) throw new Error(`Descarga falló (${res.status})`);
    return new File([await res.blob()], name, { type });
  }

  private async getJson(url: string): Promise<any> {
    if (Capacitor.isNativePlatform()) {
      const res = await CapacitorHttp.get({ url, connectTimeout: 15000, readTimeout: 30000 });
      if (res.status !== 200) throw new Error(`Gutendex respondió ${res.status}`);
      return res.data;
    }
    const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`Gutendex respondió ${res.status}`);
    return res.json();
  }
}