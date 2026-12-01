import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, Injector, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { FINAL_STAGE, payoutStages, resolveSetup, stageLabel } from '@mas/models';
import { MatIcon } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { DateInputComponent, LoaderComponent, SpinnerComponent } from '@mas/frontend-shared-components';
import { AMOUNT_PATTERN, normalizeAmount, ProgramPaymentsStore, ProgramsStore } from '@mas/frontend-shared-data-access';
import { toDateInput } from '../monthly-progress/monthly-plan-editor.store';
import { AVATAR, CONTROL, CONTROL_SOLID, FIELD, ICON_TILE, LABEL, PILLS } from '../ui/staff-ui';
import { WindowFrameComponent } from '../ui/window-frame.component';
import { openWindow } from '../ui/open-window';
import {
  PROOF_TYPES,
  proofProblem,
  RecordPaymentData,
  RecordPaymentDialogComponent,
} from './record-payment-dialog.component';

export type PaymentDetailsData = { paymentId: string; name: string; initials: string };

@Component({
  selector: 'mas-payment-details-dialog',
  imports: [DateInputComponent, LoaderComponent, MatIcon, ReactiveFormsModule, SpinnerComponent, WindowFrameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mas-window-frame
      [heading]="'Payment to ' + data.name"
      headingId="payment-details-heading"
      [subtitle]="'Participant in ' + programs.programName()"
      [busy]="payments.saving()"
    >
      <span windowLead [class]="avatarClass" aria-hidden="true">{{ data.initials }}</span>
      @if (payment(); as view) {
        <div class="grid gap-5 p-4 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] sm:p-5">
          <div class="flex min-w-0 flex-col gap-2">
            @if (payments.proofLoading()) {
              <div class="flex aspect-[4/3] items-center justify-center rounded-xl bg-ink/5">
                <mas-loader label="Loading the proof" />
              </div>
            } @else if (proof(); as file) {
              @if (file.isImage) {
                <a
                  [href]="file.url"
                  target="_blank"
                  rel="noopener"
                  class="block overflow-hidden rounded-xl bg-ink/5 p-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  [attr.aria-label]="'Open ' + file.name + ' full size'"
                >
                  <img [src]="file.url" alt="Photo of the check" class="max-h-80 w-full rounded-lg object-contain" />
                </a>
              } @else {
                <a
                  [href]="file.url"
                  target="_blank"
                  rel="noopener"
                  class="flex items-center gap-3 rounded-xl border border-brand/25 bg-surface-raised/70 p-3 text-sm font-bold transition-colors hover:border-brand/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <span [class]="iconTileClass" aria-hidden="true">
                    <mat-icon class="mas-icon-md">description</mat-icon>
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate">{{ file.name }}</span>
                    <span class="block text-xs font-normal text-ink-muted">Opens in a new tab</span>
                  </span>
                  <mat-icon class="mas-icon-sm text-ink-muted" aria-hidden="true">open_in_new</mat-icon>
                </a>
              }
            } @else {
              <p class="rounded-xl border border-dashed border-outline p-5 text-center text-sm text-ink-muted">
                We could not load the proof.
              </p>
            }
            <label [class]="controlClass + ' cursor-pointer self-start focus-within:ring-2 focus-within:ring-brand'">
              <mat-icon class="mas-icon-sm" aria-hidden="true">upload</mat-icon>
              Replace proof
              <input type="file" class="sr-only" [accept]="accept" (change)="replace($event)" />
            </label>
            @if (proofError()) {
              <p class="text-xs font-bold text-danger" role="alert">{{ proofError() }}</p>
            }
          </div>

          @if (editing()) {
            <form [formGroup]="form" class="flex flex-col gap-3" (ngSubmit)="saveDetails()" novalidate>
              <div class="flex flex-col gap-1.5">
                <label for="payment-edit-amount" [class]="labelClass">Amount paid</label>
                <input
                  id="payment-edit-amount"
                  formControlName="amount"
                  inputmode="decimal"
                  autocomplete="off"
                  [class]="fieldClass + ' tabular-nums'"
                  [attr.aria-invalid]="!!amountProblem()"
                  [attr.aria-describedby]="amountProblem() ? 'payment-edit-amount-error' : null"
                />
                @if (amountProblem()) {
                  <p id="payment-edit-amount-error" class="text-xs font-bold text-danger">{{ amountProblem() }}</p>
                }
              </div>
              <div class="flex flex-col gap-1.5">
                <label for="payment-edit-date" [class]="labelClass">Date paid</label>
                <mas-date-input inputId="payment-edit-date" formControlName="paidAt" [max]="today" />
              </div>
              <div class="flex flex-col gap-1.5">
                <label for="payment-edit-check" [class]="labelClass">Check number</label>
                <input id="payment-edit-check" formControlName="checkNumber" [class]="fieldClass" />
              </div>
              <div class="flex flex-col gap-1.5">
                <label for="payment-edit-by" [class]="labelClass">Paid by</label>
                <input id="payment-edit-by" formControlName="paidBy" [class]="fieldClass" />
              </div>
              <div class="flex flex-col gap-1.5">
                <label for="payment-edit-note" [class]="labelClass">Note</label>
                <input id="payment-edit-note" formControlName="note" [class]="fieldClass" />
              </div>
              <div class="flex justify-end gap-2">
                <button type="button" [class]="controlClass" (click)="editing.set(false)">Cancel</button>
                <button type="submit" [class]="solidClass" [disabled]="payments.saving()">
                  @if (payments.saving()) {
                    <mas-spinner />
                  }
                  Save details
                </button>
              </div>
            </form>
          } @else {
            <div class="flex min-w-0 flex-col gap-3">
              <span [class]="paidPill + ' self-start'">
                <mat-icon class="mas-icon-sm" aria-hidden="true">check_circle</mat-icon>
                {{ stageName() }} · paid · proof attached
              </span>
              <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
                <dt class="text-ink-muted">Amount</dt>
                <dd class="font-bold tabular-nums">{{ view.amountLabel }}</dd>
                <dt class="text-ink-muted">Paid on</dt>
                <dd class="font-bold">{{ view.paidOnLabel }}</dd>
                @if (view.checkNumber) {
                  <dt class="text-ink-muted">Check</dt>
                  <dd class="font-bold tabular-nums">#{{ view.checkNumber }}</dd>
                }
                @if (view.paidBy) {
                  <dt class="text-ink-muted">Paid by</dt>
                  <dd class="truncate font-bold">{{ view.paidBy }}</dd>
                }
                @if (view.note) {
                  <dt class="text-ink-muted">Note</dt>
                  <dd class="break-words">{{ view.note }}</dd>
                }
              </dl>
              <ul class="flex flex-col gap-2 border-t border-outline/55 pt-3 text-xs">
                <li class="flex items-start gap-2">
                  <mat-icon class="mas-icon-sm text-brand-strong" aria-hidden="true">person</mat-icon>
                  {{ view.recordedByLabel }}
                </li>
                <li class="flex items-start gap-2">
                  <mat-icon class="mas-icon-sm text-brand-strong" aria-hidden="true">mail</mat-icon>
                  {{ view.notifiedLabel }}
                </li>
                <li class="flex items-start gap-2">
                  <mat-icon class="mas-icon-sm text-brand-strong" aria-hidden="true">visibility</mat-icon>
                  {{ view.viewedLabel }}
                </li>
              </ul>
            </div>
          }
        </div>
        @if (payments.error()) {
          <p class="flex items-center gap-1.5 px-4 pb-4 text-xs font-bold text-danger sm:px-5" role="alert">
            <mat-icon class="mas-icon-sm" aria-hidden="true">error</mat-icon>
            {{ payments.error() }}
          </p>
        }
      } @else {
        <p class="p-5 text-sm text-ink-muted">This payment is no longer available.</p>
      }

      @if (!editing() && payment() && hasUnpaidStage()) {
        <button windowFooter type="button" [class]="controlClass + ' sm:mr-auto'" (click)="recordAnother()">
          <mat-icon class="mas-icon-sm" aria-hidden="true">add</mat-icon>
          Record another payout
        </button>
      }
      @if (!editing() && payment()) {
        <button windowFooter type="button" [class]="controlClass" (click)="startEditing()">Edit details</button>
      }
      <button windowFooter type="button" [class]="solidClass" (click)="dialogRef.close()">Done</button>
    </mas-window-frame>
  `,
})
export class PaymentDetailsDialogComponent {
  readonly dialogRef = inject(MatDialogRef<PaymentDetailsDialogComponent>);
  readonly data = inject<PaymentDetailsData>(MAT_DIALOG_DATA);
  readonly payments = inject(ProgramPaymentsStore);
  readonly programs = inject(ProgramsStore);
  private readonly snackBar = inject(MatSnackBar);
  readonly labelClass = LABEL;
  readonly fieldClass = FIELD;
  readonly avatarClass = AVATAR;
  readonly iconTileClass = ICON_TILE;
  readonly controlClass = CONTROL;
  readonly solidClass = CONTROL_SOLID;
  readonly paidPill = PILLS.soft;
  readonly accept = PROOF_TYPES.join(',');
  readonly today = toDateInput(new Date());

  readonly payment = computed(() => this.payments.views().get(this.data.paymentId) ?? null);
  readonly proof = computed(() => {
    const proof = this.payments.proof();
    return proof?.paymentId === this.data.paymentId ? proof : null;
  });
  readonly editing = signal(false);
  private readonly setup = computed(() => resolveSetup(this.programs.program()?.setup));
  readonly stageName = computed(() => stageLabel(this.setup(), this.payment()?.stage ?? FINAL_STAGE));
  readonly hasUnpaidStage = computed(() => {
    const userId = this.payment()?.userId;
    const paid = new Set((this.payments.allByParticipant().get(userId ?? '') ?? []).map(({ stage }) => stage));
    return payoutStages(this.setup()).some(({ key }) => !paid.has(key));
  });
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  readonly proofError = signal('');
  readonly form = inject(FormBuilder).nonNullable.group({
    amount: '',
    paidAt: '',
    checkNumber: '',
    paidBy: '',
    note: '',
  });
  private readonly amount = toSignal(this.form.controls.amount.valueChanges, { initialValue: '' });
  readonly amountProblem = computed(() =>
    AMOUNT_PATTERN.test(normalizeAmount(this.amount())) ? '' : 'Enter the amount paid, for example 250.00',
  );

  constructor() {
    this.payments.clearError();
    this.payments.loadProof(this.data.paymentId);
    inject(DestroyRef).onDestroy(() => this.payments.clearProof());
  }

  recordAnother(): void {
    const payment = this.payment();
    if (!payment) return;
    this.dialogRef.close();
    openWindow<RecordPaymentDialogComponent, RecordPaymentData>(this.dialog, RecordPaymentDialogComponent, {
      width: '35rem',
      labelledBy: 'record-payment-heading',
      injector: this.injector,
      data: { userId: payment.userId, name: this.data.name, initials: this.data.initials },
    });
  }

  startEditing(): void {
    const view = this.payment();
    if (!view) return;
    this.form.setValue(view.form);
    this.payments.clearError();
    this.editing.set(true);
  }

  saveDetails(): void {
    if (this.amountProblem() || !this.form.value.paidAt) return;
    this.payments.update({
      paymentId: this.data.paymentId,
      details: this.form.getRawValue(),
      onSaved: () => {
        this.editing.set(false);
        this.snackBar.open('Payment details saved');
      },
    });
  }

  replace(event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const problem = proofProblem(file);
    this.proofError.set(problem);
    if (!problem) this.payments.replaceProof({ paymentId: this.data.paymentId, proof: file });
  }
}
