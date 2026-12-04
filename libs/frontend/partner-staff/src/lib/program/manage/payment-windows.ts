import { Injector } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { openWindow } from '../ui/open-window';
import { PaymentsWindowComponent, PaymentsWindowData } from './payments-window.component';

export type PaymentPerson = { userId: string; name: string; initials: string };

export const openPaymentWindow = (
  dialog: MatDialog,
  injector: Injector,
  person: PaymentPerson,
  paymentId: string | null = null,
) =>
  openWindow<PaymentsWindowComponent, PaymentsWindowData>(dialog, PaymentsWindowComponent, {
    width: '56rem',
    labelledBy: 'payments-heading',
    injector,
    data: { ...person, paymentId },
  });
