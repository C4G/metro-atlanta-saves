import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { SpinnerComponent } from '@mas/frontend-shared-components';
import { savingsKey, TaskReviewStore } from '@mas/frontend-shared-data-access';
import { SAVINGS_REVIEW_LABELS, SavingsReviewState, TaskReviewCheckpoint } from '@mas/models';
import { CONTROL_SM, CONTROL_SOLID_SM, FIELD, LABEL, PILLS } from '../ui/staff-ui';

export type SavingsReviewEntry = {
  id: string;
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
      } @else {
        @let approving = mode() === 'approve';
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
            } @else if (approving && reported() !== null) {
              {{ entry().name }} entered {{ reported() | currency }} before staff entered amounts. Check it against the
              statement.
            } @else if (editing() || approving) {
              Enter the amount shown on the statement.
            } @else if (state === 'rejected') {
              The statement was not accepted. You can still enter the amount.
            } @else {
              No statement yet. You can still enter the amount, or upload a statement below.
            }
          </p>
          <div class="flex flex-wrap justify-end gap-2">
            @if (editing()) {
              <button type="button" [class]="controlSmClass" (click)="editing.set(false)">Cancel</button>
            } @else if (approving) {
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
              {{ approving ? 'Approve and save' : 'Save amount' }}
            </button>
          </div>
          @if (confirmingReject() && approving) {
            <div
              id="savings-reject-confirm"
              class="flex flex-col gap-2 rounded-xl border border-warn-ink/40 bg-warn-soft p-3 text-sm text-warn-ink"
              role="alert"
            >
              <p>
                <b>Send the statement back?</b>
                {{ entry().name }} gets an email asking for a new one. You can still enter the amount for Month
                {{ entry().month }} afterwards.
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
  readonly mode = computed(() => (this.entry().savings === 'waiting' && !this.editing() ? 'approve' : 'enter'));
  readonly saving = computed(() => {
    const { checkpoint, id, month } = this.entry();
    return this.store.savingsSaving() === savingsKey(checkpoint?.id, id, month);
  });

  private readonly resetEffect = effect(() => {
    const { checkpoint, savings } = this.entry();
    untracked(() => {
      this.editing.set(false);
      this.problem.set('');
      this.touched.set(false);
      this.confirmingReject.set(false);
      this.draft.set(
        savings === 'waiting' && checkpoint?.reportedSavedMoney != null ? String(checkpoint.reportedSavedMoney) : '',
      );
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
    const { checkpoint, id: userId, month } = this.entry();
    const savedMoney = parseAmount(this.draft());
    if (savedMoney === null) {
      this.problem.set('Enter an amount of 0 or more, with up to two decimal places.');
      return;
    }
    const onSaved = () => this.editing.set(false);
    this.touched.set(true);
    if (this.mode() === 'approve' && checkpoint) {
      this.store.reviewSavings({ action: 'approve', checkpointId: checkpoint.id, savedMoney, onSaved });
      return;
    }
    this.store.reviewSavings({
      action: 'edit',
      checkpointId: checkpoint?.id ?? null,
      userId,
      month,
      savedMoney,
      onSaved,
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
