import {
  ChangeDetectionStrategy, Component, ElementRef, HostListener, inject, signal,
} from '@angular/core';
import { ThemeService } from '../../core/services/theme.service';
import { Palette, PaletteService } from '../../core/services/palette.service';

@Component({
  selector: 'app-theme',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './theme.html',
  host: { class: 'relative block' },
})
export class Theme {
  private readonly themeService = inject(ThemeService);
  private readonly paletteService = inject(PaletteService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly open = signal(false);
  protected readonly isDark = this.themeService.isDark;
  protected readonly palette = this.paletteService.palette;

  /** Solo el acento: es lo que identifica a cada paleta. */
  protected readonly palettes: { value: Palette; label: string; accent: string }[] = [
    { value: 'paper', label: 'Papel', accent: '#9a6a35' },
    { value: 'ocean', label: 'Océano', accent: '#2b6f9e' },
    { value: 'forest', label: 'Bosque', accent: '#6b7f2a' },
  ];

  protected toggle(): void {
    this.open.update((v) => !v);
  }

  protected setPalette(p: Palette): void {
    this.paletteService.set(p);
  }

  protected toggleMode(): void {
    this.themeService.setTheme(this.isDark() ? 'light' : 'dark');
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(e: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) {
      this.open.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.open.set(false);
  }
}