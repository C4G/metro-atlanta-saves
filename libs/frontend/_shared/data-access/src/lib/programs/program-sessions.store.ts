import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { nextSessionWithin, ProgramSessionView, SaveProgramSession } from '@mas/models';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { exhaustMap, pipe, switchMap, tap } from 'rxjs';

type ProgramSessionsState = {
  programId: string;
  sessions: ProgramSessionView[];
  loading: boolean;
  saving: boolean;
  error: string;
};

const initialState: ProgramSessionsState = {
  programId: '',
  sessions: [],
  loading: false,
  saving: false,
  error: '',
};

const sessionErrorMessage = (error: unknown) => {
  const message = error instanceof HttpErrorResponse ? error.error?.message : null;
  return Array.isArray(message) && typeof message[0] === 'string'
    ? message[0]
    : 'We could not save the session. Please try again.';
};

const sortSessions = (sessions: ProgramSessionView[]) =>
  [...sessions].sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());

export const ProgramSessionsStore = signalStore(
  withState(initialState),
  withComputed(({ sessions }) => ({
    nextSession: computed(() => nextSessionWithin(sessions(), new Date())),
    byMonth: computed(() => {
      const grouped = new Map<number, ProgramSessionView[]>();
      for (const session of sessions()) grouped.set(session.month, [...(grouped.get(session.month) ?? []), session]);
      return grouped;
    }),
  })),
  withMethods((store, http = inject(HttpClient)) => {
    const base = () => `/api/programs/${store.programId()}/sessions`;
    return {
      load: rxMethod<string>(
        pipe(
          tap((programId) => patchState(store, { programId, sessions: [], loading: true, error: '' })),
          switchMap((programId) =>
            http.get<ProgramSessionView[]>(`/api/programs/${programId}/sessions`).pipe(
              tapResponse({
                next: (sessions) => patchState(store, { sessions: sortSessions(sessions) }),
                error: () => patchState(store, { sessions: [] }),
                finalize: () => patchState(store, { loading: false }),
              }),
            ),
          ),
        ),
      ),
      save: rxMethod<{ id: string | null; session: SaveProgramSession; onSaved: () => void }>(
        pipe(
          tap(() => patchState(store, { saving: true, error: '' })),
          exhaustMap(({ id, session, onSaved }) =>
            (id
              ? http.patch<ProgramSessionView>(`${base()}/${id}`, session)
              : http.post<ProgramSessionView>(base(), session)
            ).pipe(
              tapResponse({
                next: (saved) => {
                  patchState(store, {
                    sessions: sortSessions([...store.sessions().filter((item) => item.id !== saved.id), saved]),
                  });
                  onSaved();
                },
                error: (error) => patchState(store, { error: sessionErrorMessage(error) }),
                finalize: () => patchState(store, { saving: false }),
              }),
            ),
          ),
        ),
      ),
      remove: rxMethod<{ id: string; onRemoved: () => void }>(
        pipe(
          tap(() => patchState(store, { saving: true, error: '' })),
          exhaustMap(({ id, onRemoved }) =>
            http.delete(`${base()}/${id}`).pipe(
              tapResponse({
                next: () => {
                  patchState(store, { sessions: store.sessions().filter((item) => item.id !== id) });
                  onRemoved();
                },
                error: () => patchState(store, { error: 'We could not remove the session. Please try again.' }),
                finalize: () => patchState(store, { saving: false }),
              }),
            ),
          ),
        ),
      ),
      clearError: () => patchState(store, { error: '' }),
    };
  }),
);
