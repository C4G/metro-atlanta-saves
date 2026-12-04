import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { ProgramPaymentsStore, ProgramsStore } from '@mas/frontend-shared-data-access';
import { FINAL_STAGE, resolveSetup, stageLabel } from '@mas/models';
import { AVATAR, CONTROL_SOLID } from '../ui/staff-ui';
import { WindowFrameComponent } from '../ui/window-frame.component';
import { PaymentDetailComponent } from './payment-detail.component';
import { PaymentFormComponent } from './payment-form.component';

export type PaymentsWindowData = { userId: string; name: string; initials: string; paymentId?: string | null };

export const paymentCountLabel = (count: number) =>
  count === 0 ? 'No payments yet' : count === 1 ? '1 payment' : `${count} payments`;

@Component({
  selector: 'mas-payments-window',
  imports: [MatIcon, PaymentDetailComponent, PaymentFormComponent, WindowFrameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mas-window-frame
      [heading]="'Payments to ' + data.name"
      headingId="payments-heading"
      [subtitle]="'Participant in ' + programs.programName() + ' · ' + countLabel()"
      [busy]="payments.saving()"
    >
      <span windowLead [class]="avatarClass" aria-hidden="true">{{ data.initials }}</span>
      <div class="grid min-h-full sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div class="flex flex-col gap-2 border-b border-outline/55 p-3 sm:border-b-0 sm:border-r sm:p-4">
          @if (rows().length) {
            <ul class="flex flex-col gap-2" aria-label="Payments">
              @for (row of rows(); track row.id) {
                @let selected = !adding() && shownId() === row.id;
                <li>
                  <button
                    type="button"
                    class="flex w-full items-center gap-3 rounded-xl border bg-surface-raised/70 p-2.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    [class]="
                      selected ? 'border-brand ring-1 ring-inset ring-brand' : 'border-outline/65 hover:border-brand/70'
                    "
                    [attr.aria-current]="selected ? 'true' : null"
                    (click)="select(row.id)"
                  >
                    <span
                      class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-strong"
                      aria-hidden="true"
                    >
                      <mat-icon class="mas-icon-sm">payments</mat-icon>
                    </span>
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-sm font-bold">{{ row.label }}</span>
                      <span class="block truncate text-xs text-ink-muted">{{ row.meta }}</span>
                    </span>
                    <span class="shrink-0 text-sm font-bold tabular-nums">{{ row.amountLabel }}</span>
                  </button>
                </li>
              }
            </ul>
          }
          <button
            type="button"
            class="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed text-sm font-bold text-brand-strong transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            [class]="
              adding()
                ? 'border-solid border-brand bg-surface-raised'
                : 'border-brand/55 hover:border-brand hover:bg-brand-soft/30'
            "
            [attr.aria-pressed]="adding()"
            (click)="adding.set(true)"
          >
            <mat-icon class="mas-icon-sm" aria-hidden="true">add</mat-icon>
            Add payment
          </button>
        </div>
        <div class="min-w-0 p-4 sm:p-5">
          @if (adding()) {
            <mas-payment-form
              [userId]="data.userId"
              [name]="data.name"
              [canCancel]="rows().length > 0"
              (saved)="recorded($event.id)"
              (cancelled)="adding.set(false)"
            />
          } @else if (shownId(); as paymentId) {
            <mas-payment-detail [paymentId]="paymentId" />
          }
        </div>
      </div>
      <button windowFooter type="button" [class]="solidClass" (click)="dialogRef.close()">Done</button>
    </mas-window-frame>
  `,
})
export class PaymentsWindowComponent {
  readonly dialogRef = inject(MatDialogRef<PaymentsWindowComponent>);
  readonly data = inject<PaymentsWindowData>(MAT_DIALOG_DATA);
  readonly payments = inject(ProgramPaymentsStore);
  readonly programs = inject(ProgramsStore);
  readonly avatarClass = AVATAR;
  readonly solidClass = CONTROL_SOLID;

  private readonly setup = computed(() => resolveSetup(this.programs.program()?.setup));
  readonly rows = computed(() =>
    [...(this.payments.allByParticipant().get(this.data.userId) ?? [])]
      .sort(
        (a, b) =>
          new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime() ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .flatMap((payment) => {
        const view = this.payments.views().get(payment.id);
        if (!view) return [];
        const meta = [view.paidOnLabel, view.checkNumber ? `Check #${view.checkNumber}` : '', view.proofCountLabel]
          .filter(Boolean)
          .join(' · ');
        return [
          {
            id: payment.id,
            label: stageLabel(this.setup(), payment.stage ?? FINAL_STAGE),
            meta,
            amountLabel: view.amountLabel,
          },
        ];
      }),
  );
  readonly countLabel = computed(() => paymentCountLabel(this.rows().length));
  readonly selectedId = signal<string | null>(this.data.paymentId ?? null);
  readonly adding = signal(!this.rows().length);
  readonly shownId = computed(() => {
    const id = this.selectedId();
    return this.rows().some((row) => row.id === id) ? id : (this.rows()[0]?.id ?? null);
  });

  select(id: string): void {
    this.selectedId.set(id);
    this.adding.set(false);
  }

  recorded(id: string): void {
    this.select(id);
  }
}
