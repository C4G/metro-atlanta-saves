import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { DateInputComponent, SpinnerComponent } from '@mas/frontend-shared-components';
import { AMOUNT_PATTERN, normalizeAmount, ProgramPaymentsStore, ProgramsStore } from '@mas/frontend-shared-data-access';
import { FINAL_STAGE, payoutStages, ProgramSetup, resolveSetup } from '@mas/models';
import { toDateInput } from '../monthly-progress/monthly-plan-editor.store';
import {
  AVATAR,
  CONTROL,
  CONTROL_PRIMARY,
  CONTROL_SM,
  CONTROL_SOLID,
  FIELD,
  ICON_TILE,
  LABEL,
  ROW,
} from '../ui/staff-ui';
import { WindowFrameComponent } from '../ui/window-frame.component';

export type RecordPaymentData = { userId: string; name: string; initials: string };

export const stageChoices = (setup: ProgramSetup, paidStages: string[]) =>
  payoutStages(setup).map((stage) => ({
    ...stage,
    label: stage.amount ? stage.label + ' · $' + stage.amount : stage.label,
    paid: paidStages.includes(stage.key),
  }));

export const PROOF_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'];
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;

export const proofProblem = (file: File) =>
  !PROOF_TYPES.includes(file.type)
    ? 'Choose a JPG, PNG, WebP, HEIC or PDF file.'
    : file.size > MAX_PROOF_BYTES
      ? 'Choose a file smaller than 5 MB.'
      : '';

export const MAX_PROOF_FILES = 10;

export type PendingProof = { key: number; file: File; preview: string };

export const takeProofs = (current: number, files: File[]) => {
  const room = Math.max(0, MAX_PROOF_FILES - current);
  const bad = files.find((file) => proofProblem(file));
  const usable = files.filter((file) => !proofProblem(file));
  const accepted = usable.slice(0, room);
  const problem = bad
    ? `${bad.name}: ${proofProblem(bad)}`
    : usable.length > room
      ? `You can attach up to ${MAX_PROOF_FILES} files.`
      : '';
  return { accepted, problem };
};

export const fileSizeLabel = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

@Component({
  selector: 'mas-record-payment-dialog',
  imports: [DateInputComponent, MatIcon, ReactiveFormsModule, SpinnerComponent, WindowFrameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mas-window-frame
        heading="Record payment"
        headingId="record-payment-heading"
        [subtitle]="data.name + ' · Participant in ' + programs.programName()"
        [busy]="payments.saving()"
      >
        <span windowLead [class]="avatarClass" aria-hidden="true">{{ data.initials }}</span>
        <div class="flex flex-col gap-3.5 p-4 sm:p-5">
          @if (stageOptions().length > 1) {
            <div class="flex flex-col gap-1.5">
              <span id="payment-stage" [class]="labelClass">Which payout</span>
              <div
                class="inline-flex max-w-full flex-wrap gap-1 self-start rounded-xl border border-brand/25 bg-surface-raised/70 p-1"
                role="radiogroup"
                aria-labelledby="payment-stage"
              >
                @for (option of stageOptions(); track option.key) {
                  <button
                    type="button"
                    role="radio"
                    class="flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-transparent px-2.5 text-xs font-bold text-ink-muted transition-colors hover:border-brand/40 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand aria-checked:border-brand/70 aria-checked:bg-surface-raised aria-checked:text-brand-strong disabled:cursor-default disabled:opacity-45 disabled:hover:border-transparent"
                    [attr.aria-checked]="stage() === option.key"
                    [disabled]="option.paid"
                    (click)="chooseStage(option.key)"
                  >
                    {{ option.label }}
                    @if (option.paid) {
                      <span class="font-normal">· paid</span>
                    }
                  </button>
                }
              </div>
            </div>
          }
          <div class="grid gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label for="payment-amount" [class]="labelClass">Amount paid</label>
              <span class="relative block">
                <span
                  class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted"
                  aria-hidden="true"
                >
                  $
                </span>
                <input
                  id="payment-amount"
                  formControlName="amount"
                  inputmode="decimal"
                  autocomplete="off"
                  placeholder="0.00"
                  [class]="fieldClass + ' pl-7 tabular-nums'"
                  [attr.aria-invalid]="showErrors() && !!amountProblem()"
                  [attr.aria-describedby]="showErrors() && amountProblem() ? 'payment-amount-error' : null"
                />
              </span>
              @if (showErrors() && amountProblem()) {
                <p id="payment-amount-error" class="text-xs font-bold text-danger">{{ amountProblem() }}</p>
              }
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="payment-date" [class]="labelClass">Date paid</label>
              <mas-date-input inputId="payment-date" formControlName="paidAt" [max]="today" />
            </div>
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label for="payment-check" [class]="labelClass">Check number</label>
              <input
                id="payment-check"
                formControlName="checkNumber"
                placeholder="Optional"
                autocomplete="off"
                [class]="fieldClass"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="payment-by" [class]="labelClass">Paid by</label>
              <input id="payment-by" formControlName="paidBy" autocomplete="organization" [class]="fieldClass" />
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <span id="payment-proof-label" [class]="labelClass">
              Proof of payment
              <span class="font-normal">(photos of the check or receipts, up to {{ maxProofs }})</span>
            </span>
            @if (proofs().length) {
              <ul class="flex flex-col gap-2" aria-labelledby="payment-proof-label">
                @for (item of proofs(); track item.key) {
                  <li [class]="rowClass + ' flex items-center gap-3 p-2'">
                    @if (item.preview) {
                      <img [src]="item.preview" alt="" class="h-11 w-11 shrink-0 rounded-lg object-cover" />
                    } @else {
                      <span [class]="iconTileClass" aria-hidden="true">
                        <mat-icon class="mas-icon-sm">
                          {{ item.file.type === 'application/pdf' ? 'picture_as_pdf' : 'image' }}
                        </mat-icon>
                      </span>
                    }
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-sm font-bold">{{ item.file.name }}</span>
                      <span class="block text-xs text-ink-muted">
                        {{ sizeLabel(item.file.size) }} · Ready to upload
                      </span>
                    </span>
                    <button
                      type="button"
                      class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-brand/25 text-ink-muted transition-colors hover:border-danger hover:text-danger focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      [attr.aria-label]="'Remove ' + item.file.name"
                      (click)="removeProof(item.key)"
                    >
                      <mat-icon class="mas-icon-sm" aria-hidden="true">close</mat-icon>
                    </button>
                  </li>
                }
              </ul>
              @if (proofs().length < maxProofs) {
                <span class="flex flex-wrap gap-2">
                  <label
                    [class]="controlSmClass + ' cursor-pointer focus-within:ring-2 focus-within:ring-brand sm:hidden'"
                  >
                    <mat-icon class="mas-icon-sm" aria-hidden="true">photo_camera</mat-icon>
                    Take another photo
                    <input type="file" class="sr-only" accept="image/*" capture="environment" (change)="pick($event)" />
                  </label>
                  <label [class]="controlSmClass + ' cursor-pointer focus-within:ring-2 focus-within:ring-brand'">
                    <mat-icon class="mas-icon-sm" aria-hidden="true">add</mat-icon>
                    Add more files
                    <input type="file" multiple class="sr-only" [accept]="accept" (change)="pick($event)" />
                  </label>
                </span>
              }
            } @else {
              <div
                class="flex min-h-36 flex-col items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed p-4 text-center transition-colors"
                [class]="
                  dragging()
                    ? 'border-brand bg-brand-soft/40'
                    : showErrors()
                      ? 'border-danger bg-danger/5'
                      : 'border-brand/55 bg-brand-soft/20'
                "
                role="group"
                aria-labelledby="payment-proof-label"
                (dragover)="$event.preventDefault(); dragging.set(true)"
                (dragleave)="dragging.set(false)"
                (drop)="drop($event)"
              >
                <span [class]="iconTileClass + ' !h-11 !w-11 !rounded-xl'" aria-hidden="true">
                  <mat-icon class="mas-icon-md">add_a_photo</mat-icon>
                </span>
                <span class="text-sm font-bold">
                  <span class="sm:hidden">Add photos of the check or receipts</span>
                  <span class="hidden sm:inline">Drop photos or PDFs here</span>
                </span>
                <span class="text-xs text-ink-muted">JPG, PNG, HEIC or PDF, up to 5 MB each</span>
                <span class="mt-1.5 flex flex-wrap justify-center gap-2">
                  <label
                    [class]="primarySmClass + ' cursor-pointer focus-within:ring-2 focus-within:ring-brand sm:hidden'"
                  >
                    <mat-icon class="mas-icon-sm" aria-hidden="true">photo_camera</mat-icon>
                    Take photo
                    <input type="file" class="sr-only" accept="image/*" capture="environment" (change)="pick($event)" />
                  </label>
                  <label [class]="controlSmClass + ' cursor-pointer focus-within:ring-2 focus-within:ring-brand'">
                    Choose files
                    <input type="file" multiple class="sr-only" [accept]="accept" (change)="pick($event)" />
                  </label>
                </span>
              </div>
            }
            @if (proofError()) {
              <p class="text-xs font-bold text-danger" role="alert">{{ proofError() }}</p>
            } @else if (showErrors() && !proofs().length) {
              <p class="text-xs font-bold text-danger" role="alert">Add at least one proof of payment</p>
            }
          </div>

          <div class="flex flex-col gap-1.5">
            <label for="payment-note" [class]="labelClass">Note</label>
            <input
              id="payment-note"
              formControlName="note"
              placeholder="Optional, for example what the payment is for"
              [class]="fieldClass"
            />
          </div>

          @if (payments.error()) {
            <p class="flex items-center gap-1.5 text-xs font-bold text-danger" role="alert">
              <mat-icon class="mas-icon-sm" aria-hidden="true">error</mat-icon>
              {{ payments.error() }}
            </p>
          }
        </div>

        <button
          windowFooter
          type="button"
          [class]="controlClass"
          [disabled]="payments.saving()"
          (click)="dialogRef.close()"
        >
          Cancel
        </button>
        <button windowFooter type="submit" [class]="solidClass" [disabled]="payments.saving()">
          @if (payments.saving()) {
            <mas-spinner />
          }
          Record payment
        </button>
      </mas-window-frame>
    </form>
  `,
})
export class RecordPaymentDialogComponent {
  readonly dialogRef = inject(MatDialogRef<RecordPaymentDialogComponent>);
  readonly data = inject<RecordPaymentData>(MAT_DIALOG_DATA);
  readonly payments = inject(ProgramPaymentsStore);
  readonly programs = inject(ProgramsStore);
  private readonly snackBar = inject(MatSnackBar);
  readonly labelClass = LABEL;
  readonly fieldClass = FIELD;
  readonly rowClass = ROW;
  readonly avatarClass = AVATAR;
  readonly iconTileClass = ICON_TILE;
  readonly controlClass = CONTROL;
  readonly controlSmClass = CONTROL_SM;
  readonly primarySmClass = CONTROL_PRIMARY.replace('min-h-10', 'min-h-8').replace('px-3', 'px-2.5');
  readonly solidClass = CONTROL_SOLID;
  readonly accept = PROOF_TYPES.join(',');
  readonly sizeLabel = fileSizeLabel;
  readonly today = toDateInput(new Date());

  readonly maxProofs = MAX_PROOF_FILES;
  readonly proofs = signal<PendingProof[]>([]);
  private nextKey = 0;
  readonly proofError = signal('');
  readonly dragging = signal(false);
  readonly showErrors = signal(false);
  readonly form = inject(FormBuilder).nonNullable.group({
    amount: '',
    paidAt: this.today,
    checkNumber: '',
    paidBy: this.programs.program()?.partner?.name ?? '',
    note: '',
  });
  private readonly amount = toSignal(this.form.controls.amount.valueChanges, { initialValue: '' });
  readonly amountProblem = computed(() =>
    AMOUNT_PATTERN.test(normalizeAmount(this.amount())) ? '' : 'Enter the amount paid, for example 250.00',
  );

  readonly stageOptions = computed(() =>
    stageChoices(
      resolveSetup(this.programs.program()?.setup),
      (this.payments.allByParticipant().get(this.data.userId) ?? []).map(({ stage }) => stage),
    ),
  );
  readonly stage = signal(this.stageOptions().find(({ paid }) => !paid)?.key ?? FINAL_STAGE);

  constructor() {
    this.payments.clearError();
    inject(DestroyRef).onDestroy(() => this.proofs().forEach(({ preview }) => preview && URL.revokeObjectURL(preview)));
    this.chooseStage(this.stage());
  }

  chooseStage(key: string): void {
    this.stage.set(key);
    const amount = this.stageOptions().find((option) => option.key === key)?.amount;
    if (amount) this.form.controls.amount.setValue(amount.toFixed(2));
  }

  pick(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    this.addFiles(files);
  }

  drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    this.addFiles(Array.from(event.dataTransfer?.files ?? []));
  }

  removeProof(key: number): void {
    const item = this.proofs().find((proof) => proof.key === key);
    if (item?.preview) URL.revokeObjectURL(item.preview);
    this.proofs.set(this.proofs().filter((proof) => proof.key !== key));
    this.proofError.set('');
  }

  save(): void {
    this.showErrors.set(true);
    const proofs = this.proofs().map(({ file }) => file);
    if (this.amountProblem() || !proofs.length || !this.form.value.paidAt) return;
    const value = this.form.getRawValue();
    this.payments.record({
      userId: this.data.userId,
      stage: this.stage(),
      amount: value.amount,
      paidAt: value.paidAt,
      checkNumber: value.checkNumber,
      paidBy: value.paidBy,
      note: value.note,
      proofs,
      onSaved: () => {
        this.snackBar.open(`Payment to ${this.data.name} recorded`);
        this.dialogRef.close(true);
      },
    });
  }

  private addFiles(files: File[]): void {
    if (!files.length) return;
    const { accepted, problem } = takeProofs(this.proofs().length, files);
    this.proofError.set(problem);
    this.proofs.set([
      ...this.proofs(),
      ...accepted.map((file) => ({
        key: this.nextKey++,
        file,
        preview: file.type.startsWith('image/') && file.type !== 'image/heic' ? URL.createObjectURL(file) : '',
      })),
    ]);
  }
}
