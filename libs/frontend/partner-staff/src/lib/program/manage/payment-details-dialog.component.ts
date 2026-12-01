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
  MAX_PROOF_FILES,
  PROOF_TYPES,
  RecordPaymentData,
  RecordPaymentDialogComponent,
  takeProofs,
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
            @if (payments.proofLoading() && !proofs().length) {
              <div class="flex aspect-[4/3] items-center justify-center rounded-xl bg-ink/5">
                <mas-loader label="Loading the proof" />
              </div>
            } @else if (shown(); as file) {
              @if (!file.url) {
                <p
                  class="flex items-center gap-2 rounded-xl border border-dashed border-outline p-5 text-sm text-ink-muted"
                  role="status"
                >
                  <mat-icon class="mas-icon-md shrink-0 text-warn-ink" aria-hidden="true">broken_image</mat-icon>
                  <span class="min-w-0">We could not load {{ file.name }}. You can remove it and add it again.</span>
                </p>
              } @else if (file.isImage) {
                <a
                  [href]="file.url"
                  target="_blank"
                  rel="noopener"
                  class="block overflow-hidden rounded-xl bg-ink/5 p-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  [attr.aria-label]="'Open ' + file.name + ' full size'"
                >
                  <img [src]="file.url" [alt]="file.name" class="max-h-80 w-full rounded-lg object-contain" />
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
            <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Proof of payment files">
              @for (file of proofs(); track file.id; let index = $index) {
                <button
                  type="button"
                  class="flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg border bg-surface-raised/70 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  [class]="
                    shown()?.id === file.id ? 'border-brand ring-1 ring-brand' : 'border-brand/25 hover:border-brand/70'
                  "
                  [attr.aria-pressed]="shown()?.id === file.id"
                  [attr.aria-label]="'Show proof ' + (index + 1) + ', ' + file.name"
                  (click)="selectedId.set(file.id)"
                >
                  @if (!file.url) {
                    <mat-icon class="mas-icon-md text-warn-ink" aria-hidden="true">broken_image</mat-icon>
                  } @else if (file.isImage) {
                    <img [src]="file.url" alt="" class="h-full w-full object-cover" />
                  } @else {
                    <mat-icon class="mas-icon-md text-brand-strong" aria-hidden="true">description</mat-icon>
                  }
                </button>
              }
              @if ((payment()?.proofs?.length ?? 0) < maxProofs) {
                <label
                  class="flex h-12 w-12 cursor-pointer items-center justify-center rounded-lg border border-dashed border-brand/55 text-brand-strong transition-colors focus-within:ring-2 focus-within:ring-brand hover:border-brand hover:bg-brand-soft/30"
                >
                  @if (payments.saving() && adding()) {
                    <mas-spinner />
                  } @else {
                    <mat-icon class="mas-icon-md" aria-hidden="true">add</mat-icon>
                  }
                  <span class="sr-only">Add proof of payment</span>
                  <input
                    type="file"
                    multiple
                    class="sr-only"
                    [accept]="accept"
                    [disabled]="payments.saving()"
                    (change)="add($event)"
                  />
                </label>
              }
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
              <span>{{ payment()?.proofCountLabel }} · up to {{ maxProofs }}</span>
              @if (shown() && proofs().length > 1) {
                <button
                  type="button"
                  class="inline-flex min-h-8 items-center gap-1 rounded-lg px-1 font-bold text-danger hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-45"
                  [disabled]="payments.saving()"
                  (click)="removeShown()"
                >
                  <mat-icon class="mas-icon-sm" aria-hidden="true">delete</mat-icon>
                  Remove this proof
                </button>
              }
            </div>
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
                {{ stageName() }} · paid · {{ view.proofCountLabel }} attached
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
  readonly maxProofs = MAX_PROOF_FILES;
  readonly proofs = computed(() => this.payments.proofs().filter(({ paymentId }) => paymentId === this.data.paymentId));
  readonly selectedId = signal<string | null>(null);
  readonly adding = signal(false);
  readonly shown = computed(() => this.proofs().find(({ id }) => id === this.selectedId()) ?? this.proofs()[0] ?? null);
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
    this.payments.loadProofs(this.data.paymentId);
    inject(DestroyRef).onDestroy(() => this.payments.clearProofs());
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

  add(event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    const { accepted, problem } = takeProofs(this.payment()?.proofs.length ?? 0, files);
    this.proofError.set(problem);
    if (!accepted.length) return;
    this.adding.set(true);
    this.payments.addProofs({ paymentId: this.data.paymentId, files: accepted });
  }

  removeShown(): void {
    const proof = this.shown();
    if (!proof || this.proofs().length < 2) return;
    this.selectedId.set(null);
    this.payments.removeProof({ paymentId: this.data.paymentId, proofId: proof.id });
  }
}
