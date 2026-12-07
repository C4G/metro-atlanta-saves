import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { ReceiptTrackerComponent, SpinnerComponent } from '@mas/frontend-shared-components';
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

export const parseCreditScore = (value: string): number | null | undefined => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d{1,3}$/.test(trimmed)) return undefined;
  return Number(trimmed);
};

export const parseAmount = (value: string): number | null => {
  const trimmed = value.replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const amount = Number(trimmed);
  return amount < 1_000_000 ? amount : null;
};

@Component({
  selector: 'mas-savings-review',
  imports: [CurrencyPipe, DatePipe, MatIcon, ReceiptTrackerComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let state = entry().savings;
    @let checkpoint = entry().checkpoint;
    <div class="flex flex-col gap-3 rounded-xl border border-dashed border-brand/30 p-3 sm:p-4">
      <mas-receipt-tracker [state]="state" [label]="'Receipt progress for ' + entry().name" />

      @if (state === 'confirmed' && !editing()) {
        <div class="flex flex-col items-center gap-1 text-center">
          <p class="text-3xl font-black tabular-nums">{{ checkpoint?.savedMoney | currency }}</p>
          <p class="flex flex-wrap items-center justify-center gap-1 text-xs text-ink-muted">
            <mat-icon class="mas-icon-sm" aria-hidden="true">person</mat-icon>
            @if (checkpoint?.savingsConfirmedBy; as by) {
              Approved by {{ by.firstName }} {{ by.lastName }}
            } @else {
              Approved by staff
            }
            @if (checkpoint?.savingsConfirmedAt; as at) {
              on {{ at | date: 'MMM d, y' }}
            }
          </p>
          @if (tracksCredit() && creditShown()) {
            <p class="text-xs text-ink-muted">
              Credit score
              <span class="font-bold tabular-nums text-ink">{{ checkpoint?.creditScore }}</span>
            </p>
          }
          <button type="button" [class]="controlSmClass + ' mt-1'" (click)="startEdit()">
            <mat-icon class="mas-icon-sm" aria-hidden="true">edit</mat-icon>
            {{ tracksCredit() ? 'Change amount or score' : 'Change amount' }}
          </button>
        </div>
      } @else {
        @if (!editing()) {
          <div class="flex flex-col items-center gap-1 text-center">
            @switch (state) {
              @case ('waiting') {
                <span [class]="pills.waiting">Pending approval</span>
                <span class="text-xs text-ink-muted">Check the amount against the receipt in Documents below.</span>
              }
              @case ('rejected') {
                <span [class]="pills.rejected">Not accepted</span>
                <span class="text-xs text-ink-muted">
                  {{ entry().name }} was asked for a new receipt. You can still enter the amount.
                </span>
              }
              @default {
                <span class="text-xs text-ink-muted">
                  No receipt yet. You can still enter the amount, or upload a receipt below.
                </span>
              }
            }
          </div>
        }
        <form class="flex flex-col gap-2" (submit)="$event.preventDefault(); save()">
          <div class="grid gap-3" [class.sm:grid-cols-[minmax(0,1fr)_8rem]]="tracksCredit()">
            <div class="flex min-w-0 flex-col gap-1.5">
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
            </div>
            @if (tracksCredit()) {
              <div class="flex min-w-0 flex-col gap-1.5">
                <label [for]="inputId() + '-credit'" [class]="labelClass">
                  Credit score
                  <span class="font-normal">(optional)</span>
                </label>
                <input
                  [id]="inputId() + '-credit'"
                  [class]="fieldClass + ' tabular-nums'"
                  inputmode="numeric"
                  autocomplete="off"
                  maxlength="3"
                  [value]="creditDraft()"
                  (input)="onCreditInput($event)"
                />
              </div>
            }
          </div>
          <p [id]="inputId() + '-hint'" class="text-xs text-ink-muted">
            @if (problem(); as message) {
              <span class="font-bold text-danger" role="alert">{{ message }}</span>
            } @else if (mode() === 'approve' && reported() !== null) {
              {{ entry().name }} reported {{ reported() | currency }}. Check it against the receipt.
            } @else {
              Enter the amount shown on the receipt.
            }
          </p>
          <div class="flex flex-wrap justify-end gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
            @if (editing()) {
              <button type="button" [class]="controlSmClass" (click)="editing.set(false)">Cancel</button>
            } @else if (mode() === 'approve') {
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
              } @else if (mode() === 'approve') {
                <mat-icon class="mas-icon-sm" aria-hidden="true">check</mat-icon>
              }
              {{ mode() === 'approve' ? 'Approve and save' : 'Save amount' }}
            </button>
          </div>
          @if (confirmingReject() && mode() === 'approve') {
            <div
              id="savings-reject-confirm"
              class="flex flex-col gap-2 rounded-xl border border-warn-ink/40 bg-warn-soft p-3 text-sm text-warn-ink"
              role="alert"
            >
              <p>
                <b>Send the receipt back?</b>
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
  readonly tracksCredit = input(false);
  readonly labels = SAVINGS_REVIEW_LABELS;
  readonly pills = SAVINGS_PILLS;
  readonly fieldClass = FIELD;
  readonly labelClass = LABEL;
  readonly controlSmClass = CONTROL_SM;
  readonly solidSmClass = CONTROL_SOLID_SM;
  readonly editing = signal(false);
  readonly draft = signal('');
  readonly creditDraft = signal('');
  readonly problem = signal('');
  readonly touched = signal(false);
  readonly confirmingReject = signal(false);
  readonly creditShown = computed(() => typeof this.entry().checkpoint?.creditScore === 'number');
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
      this.creditDraft.set(checkpoint?.creditScore != null ? String(checkpoint.creditScore) : '');
    });
  });

  onInput(event: Event): void {
    if (event.target instanceof HTMLInputElement) this.draft.set(event.target.value);
    this.problem.set('');
  }

  onCreditInput(event: Event): void {
    if (event.target instanceof HTMLInputElement) this.creditDraft.set(event.target.value);
    this.problem.set('');
  }

  startEdit(): void {
    const checkpoint = this.entry().checkpoint;
    this.draft.set(String(checkpoint?.savedMoney ?? ''));
    this.creditDraft.set(checkpoint?.creditScore != null ? String(checkpoint.creditScore) : '');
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
    const creditScore = this.tracksCredit() ? parseCreditScore(this.creditDraft()) : undefined;
    if (this.tracksCredit() && creditScore === undefined) {
      this.problem.set('Enter the credit score as a whole number, or leave it blank.');
      return;
    }
    const onSaved = () => this.editing.set(false);
    this.touched.set(true);
    if (this.mode() === 'approve' && checkpoint) {
      this.store.reviewSavings({ action: 'approve', checkpointId: checkpoint.id, savedMoney, creditScore, onSaved });
      return;
    }
    this.store.reviewSavings({
      action: 'edit',
      checkpointId: checkpoint?.id ?? null,
      userId,
      month,
      savedMoney,
      creditScore,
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
