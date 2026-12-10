import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ProgramEmailView, SendProgramEmail } from '@mas/models';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { exhaustMap, pipe, switchMap, tap } from 'rxjs';

type ProgramEmailsState = {
  programId: string;
  emails: ProgramEmailView[];
  loading: boolean;
  loadFailed: boolean;
  sending: boolean;
  error: string;
};

const initialState: ProgramEmailsState = {
  programId: '',
  emails: [],
  loading: false,
  loadFailed: false,
  sending: false,
  error: '',
};

const messageOf = (error: unknown, fallback: string) => {
  const message = error instanceof HttpErrorResponse ? error.error?.message : null;
  return Array.isArray(message) && typeof message[0] === 'string' ? message[0] : fallback;
};

export const ProgramEmailsStore = signalStore(
  withState(initialState),
  withMethods((store, http = inject(HttpClient), snackBar = inject(MatSnackBar)) => ({
    load: rxMethod<string>(
      pipe(
        tap((programId) => patchState(store, { programId, loading: true, loadFailed: false })),
        switchMap((programId) =>
          http.get<ProgramEmailView[]>(`/api/programs/${programId}/emails`).pipe(
            tapResponse({
              next: (emails) => patchState(store, { emails }),
              error: () => patchState(store, { loadFailed: true }),
              finalize: () => patchState(store, { loading: false }),
            }),
          ),
        ),
      ),
    ),
    clearError: () => patchState(store, { error: '' }),
    send: rxMethod<{ email: SendProgramEmail; onSent: () => void }>(
      pipe(
        tap(() => patchState(store, { sending: true, error: '' })),
        exhaustMap(({ email, onSent }) =>
          http.post<ProgramEmailView>(`/api/programs/${store.programId()}/emails`, email).pipe(
            tapResponse({
              next: (sent) => {
                patchState(store, { emails: [sent, ...store.emails()] });
                const total = sent.recipientCount;
                snackBar.open(
                  sent.sentCount === total
                    ? `Email sent to ${total} ${total === 1 ? 'person' : 'people'}`
                    : `Email sent to ${sent.sentCount} of ${total} people. Some addresses did not accept it.`,
                  'Close',
                );
                onSent();
              },
              error: (error) =>
                patchState(store, { error: messageOf(error, 'We could not send this email. Please try again.') }),
              finalize: () => patchState(store, { sending: false }),
            }),
          ),
        ),
      ),
    ),
  })),
);
