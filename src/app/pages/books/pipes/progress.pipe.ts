import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'progress', standalone: true })
export class ProgressPipe implements PipeTransform {
  transform(value?: number | null): number {
    return Math.min(100, Math.max(0, Math.round(value ?? 0)));
  }
}