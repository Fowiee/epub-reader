import { Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import { EpubReaderService, READER_FONTS } from '../../../core/services/epub-reader.service';
import { DEFAULT_READER_SETTINGS, SettingsService } from '../../../core/services/settings.service';

export type ReaderPrefsValue = Awaited<ReturnType<SettingsService['getReaderSettings']>>;

export const fontCss = (id: string): string | null =>
  READER_FONTS.find((f) => f.id === id)?.css ?? null;

const SAVE_DEBOUNCE_MS = 400;

/** Ajustes de lectura de UN lector abierto: estado, aplicación al libro y guardado con debounce. */
@Injectable()
export class ReaderPreferences implements OnDestroy {
  private readonly service = inject(SettingsService);
  private readonly reader = inject(EpubReaderService);

  readonly value = signal<ReaderPrefsValue>({ ...DEFAULT_READER_SETTINGS });
  readonly margin = computed(() => this.value().margin);

  private timer?: ReturnType<typeof setTimeout>;
  private dirty = false;

  async load(): Promise<void> {
    this.value.set(await this.service.getReaderSettings());
  }

  /** Aplica los ajustes al libro recién abierto. */
  applyToReader(): void {
    const { fontSize, fontId, lineHeight } = this.value();
    this.reader.setFontSize(fontSize);
    this.reader.setFontFamily(fontCss(fontId));
    this.reader.setLineHeight(lineHeight);
    this.reader.relayout(); // el margen (padding del contenedor) ya está puesto
  }

  patch(change: Partial<ReaderPrefsValue>): void {
    this.value.update((v) => ({ ...v, ...change }));
    const v = this.value();

    if (change.fontSize !== undefined) this.reader.setFontSize(v.fontSize);
    if (change.fontId !== undefined) this.reader.setFontFamily(fontCss(v.fontId));
    if (change.lineHeight !== undefined) this.reader.setLineHeight(v.lineHeight);
    if (change.margin !== undefined) this.reader.relayout();

    this.dirty = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), SAVE_DEBOUNCE_MS);
  }

  /** Si salimos del lector con un cambio pendiente, se guarda ya. */
  ngOnDestroy(): void {
    if (this.dirty) this.flush();
  }

  private flush(): void {
    clearTimeout(this.timer);
    this.dirty = false;
    this.service
      .saveReaderSettings(this.value())
      .catch((err) => console.error('Error guardando ajustes:', err));
  }
}