import { formatCurrency, formatDate } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, LOCALE_ID } from '@angular/core';
import { FINAL_STAGE, ParticipantPayment } from '@mas/models';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { catchError, exhaustMap, forkJoin, map, of, pipe, switchMap, tap } from 'rxjs';

export type PaymentDetails = {
  name: string;
  amount: string;
  paidAt: string;
  checkNumber: string;
  paidBy: string;
  note: string;
};

export type PaymentForm = PaymentDetails & {
  userId: string;
  stage?: string;
  proofs: File[];
  onSaved: (payment: ParticipantPayment) => void;
};

export type PaymentProof = { id: string; paymentId: string; url: string; name: string; isImage: boolean };

export const MAX_PAYMENT_PROOFS = 10;

type PaymentsState = {
  programId: string;
  payments: ParticipantPayment[];
  saving: boolean;
  error: string;
  proofs: PaymentProof[];
  proofLoading: boolean;
};

const initialState: PaymentsState = {
  programId: '',
  payments: [],
  saving: false,
  error: '',
  proofs: [],
  proofLoading: false,
};

export const AMOUNT_PATTERN = /^(?!0+(\.0+)?$)\d{1,7}(\.\d{1,2})?$/;

export const DISPLAYABLE_PROOF_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export const normalizeAmount = (value: string) => value.replace(/[$,\s]/g, '');

export const paymentDate = (value: string) => new Date(`${value}T12:00`).toISOString();

export const paymentDateInput = (value: Date | string) => {
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const paymentsByParticipant = (payments: ParticipantPayment[]) =>
  new Map(
    payments.filter(({ stage }) => (stage ?? FINAL_STAGE) === FINAL_STAGE).map((payment) => [payment.userId, payment]),
  );

const allPaymentsByParticipant = (payments: ParticipantPayment[]) => {
  const grouped = new Map<string, ParticipantPayment[]>();
  for (const payment of payments) grouped.set(payment.userId, [...(grouped.get(payment.userId) ?? []), payment]);
  return grouped;
};

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof HttpErrorResponse && Array.isArray(error.error?.message) && error.error.message[0]
    ? String(error.error.message[0])
    : fallback;

const detailsForm = ({ name, amount, paidAt, checkNumber, paidBy, note }: PaymentDetails) => ({
  name: name.trim(),
  amount: normalizeAmount(amount),
  paidAt: paymentDate(paidAt),
  checkNumber: checkNumber.trim(),
  paidBy: paidBy.trim(),
  note: note.trim(),
});

export const ProgramPaymentsStore = signalStore(
  withState(initialState),
  withComputed(({ payments }, locale = inject(LOCALE_ID)) => ({
    byParticipant: computed(() => paymentsByParticipant(payments())),
    allByParticipant: computed(() => allPaymentsByParticipant(payments())),
    views: computed(
      () =>
        new Map(
          payments().map((payment) => [
            payment.id,
            {
              ...payment,
              amountLabel: formatCurrency(payment.amount, locale, '$', 'USD', '1.2-2'),
              paidOnLabel: formatDate(payment.paidAt, 'MMM d, y', locale),
              recordedByLabel: payment.recordedBy
                ? `Recorded by ${payment.recordedBy.firstName} ${payment.recordedBy.lastName}`.trim()
                : 'Recorded by a former staff member',
              notifiedLabel: payment.notifiedAt
                ? `Emailed on ${formatDate(payment.notifiedAt, 'MMM d, y', locale)}`
                : 'Email not sent',
              viewedLabel: payment.proofViewedAt
                ? `Participant opened the proof on ${formatDate(payment.proofViewedAt, 'MMM d, y', locale)}`
                : 'Participant hasn’t opened the proof yet',
              proofCountLabel: `${payment.proofs.length} ${payment.proofs.length === 1 ? 'proof' : 'proofs'}`,
              form: {
                name: payment.name ?? '',
                amount: payment.amount.toFixed(2),
                paidAt: paymentDateInput(payment.paidAt),
                checkNumber: payment.checkNumber ?? '',
                paidBy: payment.paidBy ?? '',
                note: payment.note ?? '',
              },
            },
          ]),
        ),
    ),
  })),
  withMethods((store, http = inject(HttpClient)) => {
    const base = () => `/api/users-on-programs/program/${store.programId()}`;
    const replace = (payment: ParticipantPayment) =>
      patchState(store, { payments: store.payments().map((item) => (item.id === payment.id ? payment : item)) });
    const clearProofs = () => {
      store.proofs().forEach(({ url }) => url && URL.revokeObjectURL(url));
      patchState(store, { proofs: [] });
    };
    const fetchProofs = (payment: ParticipantPayment) =>
      forkJoin(
        payment.proofs.map((proof) =>
          http.get(`${base()}/payments/${payment.id}/proofs/${proof.id}`, { responseType: 'blob' }).pipe(
            map(
              (file): PaymentProof => ({
                id: proof.id,
                paymentId: payment.id,
                url: URL.createObjectURL(file),
                name: proof.name,
                isImage: DISPLAYABLE_PROOF_TYPES.includes(file.type || proof.type),
              }),
            ),
            catchError(() =>
              of<PaymentProof>({ id: proof.id, paymentId: payment.id, url: '', name: proof.name, isImage: false }),
            ),
          ),
        ),
      );
    const showProofs = (payment: ParticipantPayment) => {
      patchState(store, { proofLoading: true });
      return (payment.proofs.length ? fetchProofs(payment) : of([])).pipe(
        tap((proofs) => {
          clearProofs();
          patchState(store, { proofs, proofLoading: false });
        }),
      );
    };
    return {
      clearError: () => patchState(store, { error: '' }),
      clearProofs,
      load: rxMethod<string>(
        pipe(
          tap((programId) => patchState(store, { programId, payments: [] })),
          switchMap((programId) =>
            http.get<ParticipantPayment[]>(`/api/users-on-programs/program/${programId}/payments`).pipe(
              tapResponse({
                next: (payments) => patchState(store, { payments }),
                error: () => patchState(store, { payments: [] }),
              }),
            ),
          ),
        ),
      ),
      record: rxMethod<PaymentForm>(
        pipe(
          tap(() => patchState(store, { saving: true, error: '' })),
          exhaustMap(({ userId, proofs, onSaved, stage, ...details }) => {
            const form = new FormData();
            Object.entries(detailsForm(details)).forEach(([key, value]) => value && form.append(key, value));
            if (stage) form.append('stage', stage);
            proofs.forEach((proof) => form.append('proof', proof));
            return http.post<ParticipantPayment>(`${base()}/participants/${userId}/payments`, form).pipe(
              tapResponse({
                next: (payment) => {
                  patchState(store, { payments: [payment, ...store.payments()] });
                  onSaved(payment);
                },
                error: (error) =>
                  patchState(store, {
                    error: errorMessage(error, 'We could not record this payment. Please try again.'),
                  }),
                finalize: () => patchState(store, { saving: false }),
              }),
            );
          }),
        ),
      ),
      update: rxMethod<{ paymentId: string; details: PaymentDetails; onSaved: () => void }>(
        pipe(
          tap(() => patchState(store, { saving: true, error: '' })),
          exhaustMap(({ paymentId, details, onSaved }) =>
            http.patch<ParticipantPayment>(`${base()}/payments/${paymentId}`, detailsForm(details)).pipe(
              tapResponse({
                next: (payment) => {
                  replace(payment);
                  onSaved();
                },
                error: (error) =>
                  patchState(store, {
                    error: errorMessage(error, 'We could not save these details. Please try again.'),
                  }),
                finalize: () => patchState(store, { saving: false }),
              }),
            ),
          ),
        ),
      ),
      addProofs: rxMethod<{ paymentId: string; files: File[] }>(
        pipe(
          tap(() => patchState(store, { saving: true, error: '' })),
          exhaustMap(({ paymentId, files }) => {
            const form = new FormData();
            files.forEach((file) => form.append('proof', file));
            return http.post<ParticipantPayment>(`${base()}/payments/${paymentId}/proofs`, form).pipe(
              tap((payment) => replace(payment)),
              switchMap((payment) => showProofs(payment)),
              tapResponse({
                next: () => undefined,
                error: (error) =>
                  patchState(store, {
                    error: errorMessage(error, 'We could not add the proof. Please try again.'),
                    proofLoading: false,
                  }),
                finalize: () => patchState(store, { saving: false }),
              }),
            );
          }),
        ),
      ),
      removeProof: rxMethod<{ paymentId: string; proofId: string }>(
        pipe(
          tap(() => patchState(store, { saving: true, error: '' })),
          exhaustMap(({ paymentId, proofId }) =>
            http.delete<ParticipantPayment>(`${base()}/payments/${paymentId}/proofs/${proofId}`).pipe(
              tapResponse({
                next: (payment) => {
                  replace(payment);
                  const removed = store.proofs().find(({ id }) => id === proofId);
                  if (removed?.url) URL.revokeObjectURL(removed.url);
                  patchState(store, { proofs: store.proofs().filter(({ id }) => id !== proofId) });
                },
                error: (error) =>
                  patchState(store, {
                    error: errorMessage(error, 'We could not remove the proof. Please try again.'),
                  }),
                finalize: () => patchState(store, { saving: false }),
              }),
            ),
          ),
        ),
      ),
      loadProofs: rxMethod<string>(
        pipe(
          switchMap((paymentId) => {
            const payment = store.payments().find(({ id }) => id === paymentId);
            if (!payment) {
              clearProofs();
              return of([]);
            }
            return showProofs(payment).pipe(
              catchError(() => {
                patchState(store, { proofLoading: false });
                return of([]);
              }),
            );
          }),
        ),
      ),
    };
  }),
  withHooks({ onDestroy: (store) => store.clearProofs() }),
);
