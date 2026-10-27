import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-dialog-shell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog"
      aria-modal="true" [attr.aria-labelledby]="labelledBy()">
      <div
        class="w-full max-w-sm rounded-xl border border-border dark:border-border-dark bg-surface-white dark:bg-surface-white-dark p-5">
        <ng-content />
      </div>
    </div>
  `,
})
export class DialogShell {
  readonly labelledBy = input.required<string>();
}