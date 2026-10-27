import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DrawerModule } from 'primeng/drawer';
import { SliderModule } from 'primeng/slider';
import { READER_FONTS } from '../../../core/services/epub-reader.service';
import { ReaderPrefsValue, fontCss } from '../reader-preferences/reader-preferences';

const LIMITS = {
  fontSize: { min: 70, max: 200, step: 10 },
  lineHeight: { min: 1.2, max: 2.2, step: 0.1 },
  margin: { min: 0, max: 48, step: 8 },
} as const;

type NumericKey = keyof typeof LIMITS;

@Component({
  selector: 'app-reader-settings-drawer',
  standalone: true,
  imports: [DrawerModule, SliderModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reader-settings-drawer.html',
})
export class ReaderSettingsDrawer {
  readonly open = model(false);
  readonly settings = input.required<ReaderPrefsValue>();
  readonly finished = input(false);

  readonly patch = output<Partial<ReaderPrefsValue>>();
  readonly finishedChange = output<boolean>();

  protected readonly fonts = READER_FONTS;
  protected readonly limits = LIMITS;

  protected readonly fontSize = computed(() => this.settings().fontSize);
  protected readonly fontId = computed(() => this.settings().fontId);
  protected readonly lineHeight = computed(() => this.settings().lineHeight);
  protected readonly margin = computed(() => this.settings().margin);
  protected readonly currentFontCss = computed(() => fontCss(this.fontId()));

  /** Sube o baja un ajuste numérico respetando sus límites. */
  protected nudge(key: NumericKey, direction: 1 | -1): void {
    const { min, max, step } = LIMITS[key];
    const next = Math.round((this.settings()[key] + direction * step) * 10) / 10;
    this.patch.emit({ [key]: Math.min(max, Math.max(min, next)) } as Partial<ReaderPrefsValue>);
  }
}