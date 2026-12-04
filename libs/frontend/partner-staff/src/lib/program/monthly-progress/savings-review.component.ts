import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { SpinnerComponent } from '@mas/frontend-shared-components';
import { TaskReviewStore } from '@mas/frontend-shared-data-access';
import { SAVINGS_REVIEW_LABELS, SavingsReviewState, TaskReviewCheckpoint } from '@mas/models';
import { CONTROL_SM, CONTROL_SOLID_SM, FIELD, LABEL, PILLS } from '../ui/staff-ui';

export type SavingsReviewEntry = {
  name: string;
  month: number;
  checkpoint: TaskReviewCheckpoint | null;
  savings: SavingsReviewState;
};

export const SAVINGS_PILLS: Record<SavingsReviewState, string> = {
  none: PILLS.muted,
  waiting: PILLS.warn,
  confirmed: PILLS.soft,
  rejected: PILLS.muted,
};

export const parseAmount = (value: string): number | null => {
  const trimmed = value.replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const amount = Number(trimmed);
  return amount < 1_000_000 ? amount : null;
};

@Component({
  selector: 'mas-savings-review',
  imports: [CurrencyPipe, DatePipe, MatIcon, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let state = entry().savings;
    @let checkpoint = entry().checkpoint;
    <div class="flex flex-col gap-2.5 rounded-xl border border-dashed border-brand/30 p-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs text-ink-muted">Amount saved</span>
        <span [class]="pills[state]">{{ labels[state] }}</span>
      </div>

      @if (state === 'confirmed' && !editing()) {
        <p class="text-lg font-bold tabular-nums">{{ checkpoint?.savedMoney | currency }}</p>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-xs text-ink-muted">
            @if (checkpoint?.savingsConfirmedBy; as by) {
              Entered by {{ by.firstName }} {{ by.lastName }}
            } @else {
              Entered by staff
            }
            @if (checkpoint?.savingsConfirmedAt; as at) {
              on {{ at | date: 'MMM d, y' }}
            }
          </p>
          <button type="button" [class]="controlSmClass" (click)="startEdit()">
            <mat-icon class="mas-icon-sm" aria-hidden="true">edit</mat-icon>
            Change amount
          </button>
        </div>
      } @else if (state === 'waiting' || editing()) {
        <form class="flex flex-col gap-2" (submit)="$event.preventDefault(); save()">
          <label [for]="inputId()" [class]="labelClass">Amount saved this month</label>
          <span class="relative block">
            <span
              class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-subtle"
              aria-hidden="true"
            >
              $
            </span>
            <input
              [id]="inputId()"
              [class]="fieldClass + ' pl-6 tabular-nums'"
              inputmode="decimal"
              autocomplete="off"
              placeholder="0.00"
              [value]="draft()"
              [attr.aria-invalid]="!!problem()"
              [attr.aria-describedby]="inputId() + '-hint'"
              (input)="onInput($event)"
            />
          </span>
          <p [id]="inputId() + '-hint'" class="text-xs text-ink-muted">
            @if (problem(); as message) {
              <span class="font-bold text-danger" role="alert">{{ message }}</span>
            } @else if (!editing() && reported() !== null) {
              {{ entry().name }} entered {{ reported() | currency }} before staff entered amounts. Check it against the
              statement.
            } @else {
              Enter the amount shown on the statement.
            }
          </p>
          <div class="flex flex-wrap justify-end gap-2">
            @if (editing()) {
              <button type="button" [class]="controlSmClass" (click)="editing.set(false)">Cancel</button>
            } @else {
              <button
                type="button"
                [class]="controlSmClass"
                [disabled]="saving()"
                aria-controls="savings-reject-confirm"
                [attr.aria-expanded]="confirmingReject()"
                (click)="confirmingReject.set(true)"
              >
                Not accepted
              </button>
            }
            <button type="submit" [class]="solidSmClass" [disabled]="saving()">
              @if (saving()) {
                <mas-spinner />
              }
              {{ editing() ? 'Save amount' : 'Approve and save' }}
            </button>
          </div>
          @if (confirmingReject() && !editing()) {
            <div
              id="savings-reject-confirm"
              class="flex flex-col gap-2 rounded-xl border border-warn-ink/40 bg-warn-soft p-3 text-sm text-warn-ink"
              role="alert"
            >
              <p>
                <b>Send the statement back?</b>
                {{ entry().name }} gets an email asking for a new one, and no amount is saved for Month
                {{ entry().month }}.
              </p>
              <div class="flex flex-wrap justify-end gap-2">
                <button type="button" [class]="controlSmClass" (click)="confirmingReject.set(false)">Keep it</button>
                <button type="button" [class]="solidSmClass" [disabled]="saving()" (click)="reject()">
                  Send it back
                </button>
              </div>
            </div>
          }
        </form>
      } @else if (state === 'rejected') {
        <p class="text-sm text-ink-muted">
          The statement was not accepted. The amount can be entered once {{ entry().name }} uploads a new one.
        </p>
      } @else {
        <p class="text-sm text-ink-muted">
          No statement yet. Enter the amount after {{ entry().name }} uploads one, or upload it below.
        </p>
      }

      @if (store.savingsError() && store.savingsSaving() === null && touched()) {
        <p class="text-xs font-bold text-danger" role="alert">{{ store.savingsError() }}</p>
      }
    </div>
  `,
  host: { class: 'block' },
})
export class SavingsReviewComponent {
  readonly store = inject(TaskReviewStore);
  readonly entry = input.required<SavingsReviewEntry>();
  readonly labels = SAVINGS_REVIEW_LABELS;
  readonly pills = SAVINGS_PILLS;
  readonly fieldClass = FIELD;
  readonly labelClass = LABEL;
  readonly controlSmClass = CONTROL_SM;
  readonly solidSmClass = CONTROL_SOLID_SM;
  readonly editing = signal(false);
  readonly draft = signal('');
  readonly problem = signal('');
  readonly touched = signal(false);
  readonly confirmingReject = signal(false);
  readonly reported = computed(() => this.entry().checkpoint?.reportedSavedMoney ?? null);
  readonly inputId = computed(() => `savings-${this.entry().checkpoint?.id ?? 'none'}-${this.entry().month}`);
  readonly saving = computed(() => {
    const id = this.entry().checkpoint?.id;
    return !!id && this.store.savingsSaving() === id;
  });

  private readonly resetEffect = effect(() => {
    const checkpoint = this.entry().checkpoint;
    untracked(() => {
      this.editing.set(false);
      this.problem.set('');
      this.touched.set(false);
      this.confirmingReject.set(false);
      this.draft.set(checkpoint?.reportedSavedMoney != null ? String(checkpoint.reportedSavedMoney) : '');
    });
  });

  onInput(event: Event): void {
    if (event.target instanceof HTMLInputElement) this.draft.set(event.target.value);
    this.problem.set('');
  }

  startEdit(): void {
    this.draft.set(String(this.entry().checkpoint?.savedMoney ?? ''));
    this.problem.set('');
    this.editing.set(true);
  }

  save(): void {
    const checkpointId = this.entry().checkpoint?.id;
    if (!checkpointId) return;
    const savedMoney = parseAmount(this.draft());
    if (savedMoney === null) {
      this.problem.set('Enter an amount of 0 or more, with up to two decimal places.');
      return;
    }
    this.touched.set(true);
    this.store.reviewSavings({
      action: this.editing() ? 'edit' : 'approve',
      checkpointId,
      savedMoney,
      onSaved: () => this.editing.set(false),
    });
  }

  reject(): void {
    const checkpointId = this.entry().checkpoint?.id;
    if (!checkpointId) return;
    this.touched.set(true);
    this.confirmingReject.set(false);
    this.store.reviewSavings({ action: 'reject', checkpointId });
  }
}
