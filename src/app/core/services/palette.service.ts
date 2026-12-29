import { Injectable, signal } from '@angular/core';

export type Palette = 'paper' | 'ocean' | 'forest';

const STORAGE_KEY = 'app-palette';
const PALETTES: Palette[] = ['paper', 'ocean', 'forest'];

@Injectable({ providedIn: 'root' })
export class PaletteService {
  readonly palette = signal<Palette>(this.read());

  constructor() {
    this.apply(this.palette()); // síncrono: evita el destello de la paleta por defecto
  }

  set(palette: Palette): void {
    this.palette.set(palette);
    this.apply(palette);
  }

  private apply(palette: Palette): void {
    // En <html>, no en <body>: las variables de PrimeNG (toast) se resuelven en :root
    document.documentElement.dataset['palette'] = palette;
    try {
      localStorage.setItem(STORAGE_KEY, palette);
    } catch {
      /* sin almacenamiento: la paleta dura solo la sesión */
    }
  }

  private read(): Palette {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as Palette | null;
      return saved && PALETTES.includes(saved) ? saved : 'paper';
    } catch {
      return 'paper';
    }
  }
}