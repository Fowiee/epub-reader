export interface StoreBook {
  id: number;
  title: string;
  authors: string[];
  languages: string[];
  subjects: string[];
  bookshelves: string[];
  coverUrl?: string;
  epubUrl: string;
  downloads: number;
}

export interface StorePage {
  total: number;
  next: string | null;
  books: StoreBook[];
}