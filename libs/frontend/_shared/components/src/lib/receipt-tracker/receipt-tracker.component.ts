import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { SavingsReviewState } from '@mas/models';

export type TrackerStep = { label: string; icon: string; status: 'done' | 'current' | 'failed' | 'todo' };

export const receiptSteps = (state: SavingsReviewState): TrackerStep[] => {
  const uploaded: TrackerStep = { label: 'Uploaded', icon: 'upload', status: state === 'none' ? 'todo' : 'done' };
  if (state === 'rejected') {
    return [
      uploaded,
      { label: 'Not accepted', icon: 'close', status: 'failed' },
      { label: 'Approved', icon: 'check', status: 'todo' },
    ];
  }
  return [
    uploaded,
    {
      label: 'Pending approval',
      icon: 'hourglass_top',
      status: state === 'waiting' ? 'current' : state === 'confirmed' ? 'done' : 'todo',
    },
    { label: 'Approved', icon: 'check', status: state === 'confirmed' ? 'done' : 'todo' },
  ];
};

const DOT: Record<TrackerStep['status'], string> = {
  done: 'border-brand-strong bg-brand-strong text-brand-on',
  current: 'border-warn-ink bg-warn-soft text-warn-ink',
  failed: 'border-danger bg-danger/10 text-danger',
  todo: 'border-outline bg-surface-raised text-ink-subtle',
};

const LABEL: Record<TrackerStep['status'], string> = {
  done: 'text-brand-strong',
  current: 'text-warn-ink',
  failed: 'text-danger',
  todo: 'text-ink-muted',
};

@Component({
  selector: 'mas-receipt-tracker',
  imports: [MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="relative grid grid-cols-3" [attr.aria-label]="label()">
      <span class="absolute left-[16.67%] right-[16.67%] top-[0.9375rem] h-0.5 bg-outline/70" aria-hidden="true">
        <span class="block h-full bg-brand-strong transition-[width]" [style.width.%]="progress()"></span>
      </span>
      @for (step of steps(); track step.label) {
        <li class="relative flex min-w-0 flex-col items-center gap-1.5 px-1 text-center">
          <span
            class="flex h-[1.875rem] w-[1.875rem] items-center justify-center rounded-full border-2"
            [class]="dot[step.status]"
            aria-hidden="true"
          >
            <mat-icon class="!h-4 !w-4 !text-base !leading-none">
              {{ step.status === 'done' ? 'check' : step.icon }}
            </mat-icon>
          </span>
          <span class="text-xs font-bold leading-4" [class]="text[step.status]">
            {{ step.label }}
            @if (step.status === 'current') {
              <span class="sr-only">(current step)</span>
            } @else if (step.status === 'done') {
              <span class="sr-only">(done)</span>
            }
          </span>
        </li>
      }
    </ol>
  `,
  host: { class: 'block' },
})
export class ReceiptTrackerComponent {
  readonly state = input.required<SavingsReviewState>();
  readonly label = input('Receipt progress');
  readonly dot = DOT;
  readonly text = LABEL;
  readonly steps = computed(() => receiptSteps(this.state()));
  readonly progress = computed(() => {
    const state = this.state();
    return state === 'confirmed' ? 100 : state === 'waiting' || state === 'rejected' ? 50 : 0;
  });
}
