import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MonthDates, ProgramSetup, ProgramTemplateView, TemplateSession, TemplateTask } from '@mas/models';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { exhaustMap, pipe, switchMap, tap } from 'rxjs';

export type TemplateDraft = {
  name: string;
  description: string | null;
  months: number;
  startDate: string | null;
  monthDates: MonthDates[] | null;
  setup: ProgramSetup;
  workshops: string[];
  tasks: TemplateTask[];
  sessions: TemplateSession[];
};

type ProgramTemplatesState = {
  templates: ProgramTemplateView[];
  loading: boolean;
  loaded: boolean;
  saving: boolean;
  error: string;
};

const initialState: ProgramTemplatesState = { templates: [], loading: false, loaded: false, saving: false, error: '' };

const BASE = '/api/program-templates';

const messageOf = (error: unknown, fallback: string) => {
  const message = error instanceof HttpErrorResponse ? error.error?.message : null;
  return Array.isArray(message) && typeof message[0] === 'string' ? message[0] : fallback;
};

const upsert = (templates: ProgramTemplateView[], saved: ProgramTemplateView) => [
  saved,
  ...templates.filter((template) => template.id !== saved.id),
];

export const ProgramTemplatesStore = signalStore(
  withState(initialState),
  withMethods((store, http = inject(HttpClient), snackBar = inject(MatSnackBar)) => ({
    load: rxMethod<void>(
      pipe(
        tap(() => patchState(store, { loading: true, error: '' })),
        switchMap(() =>
          http.get<ProgramTemplateView[]>(BASE).pipe(
            tapResponse({
              next: (templates) => patchState(store, { templates, loaded: true }),
              error: () => patchState(store, { error: 'We could not load the templates.' }),
              finalize: () => patchState(store, { loading: false }),
            }),
          ),
        ),
      ),
    ),
    save: rxMethod<{ id: string | null; draft: TemplateDraft; onSaved: (template: ProgramTemplateView) => void }>(
      pipe(
        tap(() => patchState(store, { saving: true, error: '' })),
        exhaustMap(({ id, draft, onSaved }) =>
          (id
            ? http.patch<ProgramTemplateView>(`${BASE}/${id}`, draft)
            : http.post<ProgramTemplateView>(BASE, draft)
          ).pipe(
            tapResponse({
              next: (saved) => {
                patchState(store, { templates: upsert(store.templates(), saved) });
                snackBar.open('Template saved');
                onSaved(saved);
              },
              error: (error) =>
                patchState(store, { error: messageOf(error, 'We could not save the template. Please try again.') }),
              finalize: () => patchState(store, { saving: false }),
            }),
          ),
        ),
      ),
    ),
    saveFromProgram: rxMethod<{ programId: string; name: string; description: string | null; onSaved: () => void }>(
      pipe(
        tap(() => patchState(store, { saving: true, error: '' })),
        exhaustMap(({ programId, name, description, onSaved }) =>
          http.post<ProgramTemplateView>(`${BASE}/from-program/${programId}`, { name, description }).pipe(
            tapResponse({
              next: (saved) => {
                patchState(store, { templates: upsert(store.templates(), saved) });
                snackBar.open('Template saved');
                onSaved();
              },
              error: (error) =>
                patchState(store, { error: messageOf(error, 'We could not save the template. Please try again.') }),
              finalize: () => patchState(store, { saving: false }),
            }),
          ),
        ),
      ),
    ),
    duplicate: rxMethod<string>(
      pipe(
        exhaustMap((id) =>
          http.post<ProgramTemplateView>(`${BASE}/${id}/duplicate`, {}).pipe(
            tapResponse({
              next: (saved) => {
                patchState(store, { templates: upsert(store.templates(), saved) });
                snackBar.open('Template duplicated');
              },
              error: () => snackBar.open('We could not duplicate the template. Please try again.'),
            }),
          ),
        ),
      ),
    ),
    remove: rxMethod<string>(
      pipe(
        exhaustMap((id) =>
          http.delete(`${BASE}/${id}`).pipe(
            tapResponse({
              next: () => {
                patchState(store, { templates: store.templates().filter((template) => template.id !== id) });
                snackBar.open('Template deleted');
              },
              error: () => snackBar.open('We could not delete the template. Please try again.'),
            }),
          ),
        ),
      ),
    ),
    clearError: () => patchState(store, { error: '' }),
  })),
);
