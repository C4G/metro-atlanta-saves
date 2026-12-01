import { formatCurrency, formatDate } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { computed, inject, LOCALE_ID } from '@angular/core';
import { CREDIT_BONUS_STAGE, midStageKey, MyPayout } from '@mas/models';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { pipe, switchMap, tap } from 'rxjs';
import { MonthlyProgressStore } from './monthly-progress.store';
import { DISPLAYABLE_PROOF_TYPES } from './program-payments.store';

export type MyPayoutStatus = 'saving' | 'ready' | 'paid';

type MyPayoutState = {
  programId: string;
  payout: MyPayout | null;
  proof: { url: string; isImage: boolean } | null;
  proofLoading: boolean;
};

const initialState: MyPayoutState = { programId: '', payout: null, proof: null, proofLoading: false };

export const myPayoutStatus = (payout: MyPayout, saved: number): MyPayoutStatus | null =>
  payout.payment ? 'paid' : payout.savingsGoal == null ? null : saved >= payout.savingsGoal ? 'ready' : 'saving';

export const MyPayoutStore = signalStore(
  withState(initialState),
  withComputed(({ payout }, progress = inject(MonthlyProgressStore), locale = inject(LOCALE_ID)) => {
    const money = (value: number, digits = '1.0-0') => formatCurrency(value, locale, '$', 'USD', digits);
    return {
      view: computed(() => {
        const current = payout();
        if (!current) return null;
        const saved = progress.checkpoints().reduce((sum, checkpoint) => sum + (checkpoint.savedMoney ?? 0), 0);
        const status = myPayoutStatus(current, saved);
        if (!status) return null;
        const goal = current.savingsGoal ?? 0;
        const payment = current.payment;
        const paidByStage = new Map((current.payments ?? []).map((item) => [item.stage, item]));
        const milestone = (key: string, label: string, amount: number | null) => {
          const paid = paidByStage.get(key);
          return {
            key,
            label,
            amountLabel: money(paid?.amount ?? amount ?? 0),
            paymentId: paid?.id ?? null,
            paidOnLabel: paid ? formatDate(paid.paidAt, 'MMM d, y', locale) : '',
          };
        };
        const setup = current.setup;
        return {
          brokerage: setup?.savingsDestination === 'brokerage',
          milestones: [
            ...(setup?.midPayouts ?? []).map((item) =>
              milestone(midStageKey(item.month), `After month ${item.month}`, item.amount),
            ),
            ...(setup?.creditScore && setup.creditBonus && setup.creditBonusPayment === 'separate'
              ? [milestone(CREDIT_BONUS_STAGE, 'Credit bonus', setup.creditBonus.amount)]
              : []),
          ],
          status,
          savedLabel: money(saved),
          goalLabel: money(goal),
          toGoLabel: `${money(Math.max(goal - saved, 0))} to go`,
          percent: goal ? Math.min(100, Math.round((saved / goal) * 100)) : 100,
          payment: payment && {
            amountLabel: money(payment.amount, '1.2-2'),
            paidOnLabel: formatDate(payment.paidAt, 'MMM d, y', locale),
            checkLabel: payment.checkNumber ? `#${payment.checkNumber}` : '',
            paidBy: payment.paidBy ?? '',
            proofName: payment.proofName,
          },
        };
      }),
    };
  }),
  withMethods((store, http = inject(HttpClient)) => {
    const clearProof = () => {
      const proof = store.proof();
      if (proof) URL.revokeObjectURL(proof.url);
      patchState(store, { proof: null });
    };
    return {
      clearProof,
      load: rxMethod<string>(
        pipe(
          tap((programId) => {
            clearProof();
            patchState(store, { programId, payout: null });
          }),
          switchMap((programId) =>
            http.get<MyPayout>(`/api/users-on-programs/program/${programId}/my-payout`).pipe(
              tapResponse({
                next: (payout) => patchState(store, { payout }),
                error: () => patchState(store, { payout: null }),
              }),
            ),
          ),
        ),
      ),
      openProof: (paymentId: string) =>
        http
          .get(`/api/users-on-programs/program/${store.programId()}/my-payout/proof`, {
            params: { paymentId },
            responseType: 'blob',
          })
          .subscribe({
            next: (file) => {
              const url = URL.createObjectURL(file);
              window.open(url, '_blank', 'noopener');
              setTimeout(() => URL.revokeObjectURL(url), 60_000);
            },
          }),
      loadProof: rxMethod<void>(
        pipe(
          tap(() => patchState(store, { proofLoading: true })),
          switchMap(() =>
            http
              .get(`/api/users-on-programs/program/${store.programId()}/my-payout/proof`, { responseType: 'blob' })
              .pipe(
                tapResponse({
                  next: (file) => {
                    clearProof();
                    patchState(store, {
                      proof: {
                        url: URL.createObjectURL(file),
                        isImage: DISPLAYABLE_PROOF_TYPES.includes(
                          file.type || store.payout()?.payment?.proofType || '',
                        ),
                      },
                    });
                  },
                  error: () => patchState(store, { proof: null }),
                  finalize: () => patchState(store, { proofLoading: false }),
                }),
              ),
          ),
        ),
      ),
    };
  }),
  withHooks({ onDestroy: (store) => store.clearProof() }),
);
