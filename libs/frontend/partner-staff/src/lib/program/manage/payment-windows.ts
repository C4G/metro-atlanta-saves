import { Injector } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { openWindow } from '../ui/open-window';
import { PaymentDetailsData, PaymentDetailsDialogComponent } from './payment-details-dialog.component';
import { RecordPaymentData, RecordPaymentDialogComponent } from './record-payment-dialog.component';

export type PaymentPerson = { userId: string; name: string; initials: string };

export const openPaymentWindow = (
  dialog: MatDialog,
  injector: Injector,
  person: PaymentPerson,
  paymentId: string | null,
) =>
  paymentId
    ? openWindow<PaymentDetailsDialogComponent, PaymentDetailsData>(dialog, PaymentDetailsDialogComponent, {
        width: '44rem',
        labelledBy: 'payment-details-heading',
        injector,
        data: { paymentId, name: person.name, initials: person.initials },
      })
    : openWindow<RecordPaymentDialogComponent, RecordPaymentData>(dialog, RecordPaymentDialogComponent, {
        width: '35rem',
        labelledBy: 'record-payment-heading',
        injector,
        data: { userId: person.userId, name: person.name, initials: person.initials },
      });
