import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';

export interface DialAction {
  icon: string;
  label: string;
  run: () => void;
}

@Component({
  selector: 'app-speed-dial',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
    <div class="fixed inset-0 z-20 bg-black/30" (click)="open.set(false)"></div>
    }

    <div
      class="fixed right-4 z-30 flex flex-col-reverse items-end gap-3 [bottom:max(1.5rem,env(safe-area-inset-bottom))]">
      <button type="button" (click)="open.set(!open())" [attr.aria-expanded]="open()"
        aria-label="Acciones de la biblioteca"
        class="flex h-14 w-14 items-center justify-center rounded-full bg-blue dark:bg-blue-dark text-white dark:text-surface-white-dark shadow-lg active:opacity-80">
        <i class="pi pi-plus text-xl transition-transform duration-200" [class.rotate-45]="open()"></i>
      </button>

      @for (a of actions(); track a.label; let i = $index) {
      <button type="button" (click)="run(a)" [tabindex]="open() ? 0 : -1"
        class="flex items-center gap-3 transition-all duration-200"
        [class]="open() ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0'"
        [style.transition-delay.ms]="open() ? i * 35 : 0">
        <span
          class="rounded-lg border border-border dark:border-border-dark bg-surface-white dark:bg-surface-white-dark px-3 py-1.5 text-sm font-medium text-main dark:text-main-dark shadow">
          {{ a.label }}
        </span>
        <span
          class="flex h-11 w-11 items-center justify-center rounded-full border border-border dark:border-border-dark bg-surface-alt dark:bg-surface-alt-dark text-main dark:text-main-dark shadow">
          <i [class]="'pi ' + a.icon"></i>
        </span>
      </button>
      }
    </div>
  `,
})
export class SpeedDial {
  readonly actions = input.required<DialAction[]>();
  protected readonly open = signal(false);

  protected run(action: DialAction): void {
    this.open.set(false);
    action.run();
  }
}