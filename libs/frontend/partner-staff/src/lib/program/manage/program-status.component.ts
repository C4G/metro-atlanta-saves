import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, LOCALE_ID, output, signal } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { CONTROL, CONTROL_DANGER, LABEL, ROW } from '../ui/staff-ui';

@Component({
  selector: 'mas-program-status',
  imports: [MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-1.5">
      <span id="program-status-label" [class]="labelClass">Status</span>
      <div [class]="rowClass + ' flex flex-col gap-3 p-3'" role="group" aria-labelledby="program-status-label">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="flex min-w-0 items-start gap-2 text-sm">
            <mat-icon class="mas-icon-sm shrink-0 text-ink-muted" aria-hidden="true">
              {{ inactiveAt() ? 'inventory_2' : 'play_circle' }}
            </mat-icon>
            <span>
              <b>{{ inactiveAt() ? 'Inactive' : 'Active' }}.</b>
              {{ summary() }}
            </span>
          </p>
          @if (inactiveAt()) {
            <button type="button" [class]="controlClass" [disabled]="busy()" (click)="changed.emit(true)">
              <mat-icon class="mas-icon-sm" aria-hidden="true">restart_alt</mat-icon>
              Make active again
            </button>
          } @else if (!confirming()) {
            <button
              type="button"
              [class]="controlClass"
              [disabled]="busy()"
              aria-controls="program-status-confirm"
              [attr.aria-expanded]="confirming()"
              (click)="confirming.set(true)"
            >
              <mat-icon class="mas-icon-sm" aria-hidden="true">inventory_2</mat-icon>
              Make inactive
            </button>
          }
        </div>
        @if (confirming() && !inactiveAt()) {
          <div
            id="program-status-confirm"
            class="flex flex-col gap-3 rounded-xl border border-warn-ink/40 bg-warn-soft p-3 text-sm text-warn-ink"
            role="alert"
          >
            <p>
              <b>Make {{ programName() }} inactive?</b>
              It moves to Inactive programs, enrollment closes and task and session reminders stop. Everything saved in
              the program stays, and you can make it active again at any time.
            </p>
            <div class="flex flex-wrap justify-end gap-2">
              <button type="button" [class]="controlClass" (click)="confirming.set(false)">Keep active</button>
              <button type="button" [class]="dangerClass" [disabled]="busy()" (click)="confirm()">Make inactive</button>
            </div>
          </div>
        }
      </div>
    </div>
  `,
  host: { class: 'block' },
})
export class ProgramStatusComponent {
  private readonly locale = inject(LOCALE_ID);
  readonly programName = input.required<string>();
  readonly inactiveAt = input<Date | string | null>(null);
  readonly busy = input(false);
  readonly changed = output<boolean>();
  readonly confirming = signal(false);
  readonly labelClass = LABEL;
  readonly rowClass = ROW;
  readonly controlClass = CONTROL;
  readonly dangerClass = CONTROL_DANGER;
  readonly summary = computed(() => {
    const since = this.inactiveAt();
    return since
      ? `Listed under Inactive programs since ${formatDate(since, 'MMM d, y', this.locale)}.`
      : 'Listed under Active or Upcoming programs by its dates.';
  });

  confirm(): void {
    this.confirming.set(false);
    this.changed.emit(false);
  }
}
