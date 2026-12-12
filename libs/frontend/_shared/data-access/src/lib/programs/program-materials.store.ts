import { HttpClient, HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { MaterialKind, ProgramMaterialView } from '@mas/models';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { monthOfProgram } from '../users-on-programs/program-month';
import { ProgramsStore } from './programs.store';
import { exhaustMap, filter, mergeMap, pipe, switchMap, tap } from 'rxjs';

export type MaterialPlacement = 'program' | 'month' | 'session';

export type MaterialDraft = {
  title: string;
  description: string;
  kind: MaterialKind;
  placement: MaterialPlacement;
  month: number | null;
  sessionId: string | null;
  url: string;
  everyProgram: boolean;
  notify: boolean;
};

export type MaterialFilter = 'all' | 'video' | 'slides' | 'document' | 'link';

export const MATERIAL_FILTERS: { value: MaterialFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'video', label: 'Videos' },
  { value: 'slides', label: 'Slides' },
  { value: 'document', label: 'Documents' },
  { value: 'link', label: 'Links' },
];

export const matchesFilter = (kind: MaterialKind, filter: MaterialFilter) =>
  filter === 'all' || kind === filter || (filter === 'document' && kind === 'image');

export type MaterialGroup = { key: string; title: string; items: ProgramMaterialView[] };

export const groupMaterials = (materials: ProgramMaterialView[], currentMonth: number): MaterialGroup[] => {
  const groups: MaterialGroup[] = [
    {
      key: 'now',
      title: `This month · Month ${currentMonth}`,
      items: materials.filter(({ month }) => month === currentMonth),
    },
    {
      key: 'program',
      title: 'Whole program',
      items: materials.filter(({ month, isShared }) => month === null && !isShared),
    },
  ];
  const months = [
    ...new Set(materials.flatMap(({ month }) => (month !== null && month !== currentMonth ? [month] : []))),
  ].sort((a, b) => a - b);
  for (const month of months) {
    groups.push({
      key: `month-${month}`,
      title: `Month ${month}${month > currentMonth ? ' · coming up' : ''}`,
      items: materials.filter((item) => item.month === month),
    });
  }
  groups.push({ key: 'how-to', title: 'Portal how-to', items: materials.filter(({ isShared }) => isShared) });
  return groups.filter(({ items }) => items.length);
};

export type StaffMaterialFilter = 'all' | 'program' | 'shared' | number;

export const matchesStaffFilter = (material: ProgramMaterialView, filter: StaffMaterialFilter) =>
  filter === 'all' ||
  (filter === 'program' && !material.isShared && material.month === null) ||
  (filter === 'shared' && material.isShared) ||
  material.month === filter;

type ProgramMaterialsState = {
  programId: string;
  materials: ProgramMaterialView[];
  loading: boolean;
  loaded: boolean;
  saving: boolean;
  progress: number | null;
  error: string;
  kindFilter: MaterialFilter;
  placementFilter: StaffMaterialFilter;
};

const initialState: ProgramMaterialsState = {
  programId: '',
  materials: [],
  loading: false,
  loaded: false,
  saving: false,
  progress: null,
  error: '',
  kindFilter: 'all',
  placementFilter: 'all',
};

const materialFields = (draft: MaterialDraft) => ({
  title: draft.title.trim(),
  description: draft.description.trim(),
  kind: draft.kind,
  month: draft.placement === 'month' ? draft.month : null,
  sessionId: draft.placement === 'session' ? draft.sessionId : null,
  url: draft.url.trim(),
  everyProgram: draft.everyProgram,
  notify: draft.notify,
});

export const materialFormData = (draft: MaterialDraft, file: File | null) => {
  const form = new FormData();
  const fields = materialFields(draft);
  for (const [key, value] of Object.entries(fields)) {
    if (value === null || value === '' || (key === 'url' && file)) continue;
    form.append(key, String(value));
  }
  if (file) form.append('file', file);
  return form;
};

const messageOf = (error: unknown, fallback: string) => {
  const message = error instanceof HttpErrorResponse ? error.error?.message : null;
  if (error instanceof HttpErrorResponse && error.status === 413)
    return 'That file is too large. Videos can be up to 500 MB.';
  return Array.isArray(message) && typeof message[0] === 'string' ? message[0] : fallback;
};

export const ProgramMaterialsStore = signalStore(
  withState(initialState),
  withComputed(({ materials }) => ({
    unseenCount: computed(() => materials().filter(({ viewed }) => !viewed).length),
    byMonth: computed(() => {
      const grouped = new Map<number, ProgramMaterialView[]>();
      for (const material of materials()) {
        if (material.month !== null) grouped.set(material.month, [...(grouped.get(material.month) ?? []), material]);
      }
      return grouped;
    }),
    bySession: computed(() => {
      const grouped = new Map<string, ProgramMaterialView[]>();
      for (const material of materials()) {
        if (material.sessionId) grouped.set(material.sessionId, [...(grouped.get(material.sessionId) ?? []), material]);
      }
      return grouped;
    }),
  })),
  withComputed(({ materials, programId, kindFilter, placementFilter }, programs = inject(ProgramsStore)) => {
    const currentMonth = computed(() => {
      const program = programs.program();
      const current = program?.id === programId() ? program : null;
      return Math.max(1, monthOfProgram(current?.startDate, new Date(), current?.monthDates));
    });
    return {
      currentMonth,
      groups: computed(() =>
        groupMaterials(
          materials().filter(({ kind }) => matchesFilter(kind, kindFilter())),
          currentMonth(),
        ),
      ),
      placementOptions: computed((): { value: StaffMaterialFilter; label: string }[] => [
        { value: 'all', label: 'All' },
        { value: 'program', label: 'Whole program' },
        ...[...new Set(materials().flatMap(({ month }) => (month ? [month] : [])))]
          .sort((a, b) => a - b)
          .map((month) => ({ value: month, label: `Month ${month}` })),
        { value: 'shared', label: 'Every program' },
      ]),
      placedMaterials: computed(() =>
        materials().filter((material) => matchesStaffFilter(material, placementFilter())),
      ),
    };
  }),
  withMethods((store, http = inject(HttpClient)) => {
    const base = () => `/api/programs/${store.programId()}/materials`;
    const upsert = (saved: ProgramMaterialView) =>
      patchState(store, {
        materials: [...store.materials().filter(({ id }) => id !== saved.id), saved].sort(
          (a, b) => (a.month ?? 0) - (b.month ?? 0) || a.createdAt.localeCompare(b.createdAt),
        ),
      });
    return {
      setKindFilter: (kindFilter: MaterialFilter) => patchState(store, { kindFilter }),
      setPlacementFilter: (placementFilter: StaffMaterialFilter) => patchState(store, { placementFilter }),
      fileUrl: (id: string) => `${base()}/${id}/file`,
      load: rxMethod<string>(
        pipe(
          tap((programId) => patchState(store, { programId, loading: true, error: '' })),
          switchMap((programId) =>
            http.get<ProgramMaterialView[]>(`/api/programs/${programId}/materials`).pipe(
              tapResponse({
                next: (materials) => patchState(store, { materials, loaded: true }),
                error: () => patchState(store, { error: 'We could not load the materials.' }),
                finalize: () => patchState(store, { loading: false }),
              }),
            ),
          ),
        ),
      ),
      add: rxMethod<{ draft: MaterialDraft; file: File | null; onSaved: () => void }>(
        pipe(
          tap(() => patchState(store, { saving: true, progress: 0, error: '' })),
          exhaustMap(({ draft, file, onSaved }) =>
            http
              .post<ProgramMaterialView>(base(), materialFormData(draft, file), {
                reportProgress: true,
                observe: 'events',
              })
              .pipe(
                tap((event) => {
                  if (event.type === HttpEventType.UploadProgress && event.total) {
                    patchState(store, { progress: Math.round((event.loaded / event.total) * 100) });
                  }
                }),
                filter((event) => event.type === HttpEventType.Response),
                tapResponse({
                  next: (event) => {
                    if (event.type === HttpEventType.Response && event.body) upsert(event.body);
                    onSaved();
                  },
                  error: (error) =>
                    patchState(store, { error: messageOf(error, 'We could not add the material. Please try again.') }),
                  finalize: () => patchState(store, { saving: false, progress: null }),
                }),
              ),
          ),
        ),
      ),
      update: rxMethod<{ id: string; draft: MaterialDraft; onSaved: () => void }>(
        pipe(
          tap(() => patchState(store, { saving: true, error: '' })),
          exhaustMap(({ id, draft, onSaved }) => {
            const { everyProgram, notify, ...fields } = materialFields(draft);
            void everyProgram;
            void notify;
            return http.patch<ProgramMaterialView>(`${base()}/${id}`, { ...fields, url: fields.url || undefined }).pipe(
              tapResponse({
                next: (saved) => {
                  const current = store.materials().find((item) => item.id === id);
                  upsert({ ...saved, openedCount: current?.openedCount ?? null, viewed: current?.viewed ?? false });
                  onSaved();
                },
                error: (error) =>
                  patchState(store, { error: messageOf(error, 'We could not save the material. Please try again.') }),
                finalize: () => patchState(store, { saving: false }),
              }),
            );
          }),
        ),
      ),
      remove: rxMethod<string>(
        pipe(
          mergeMap((id) =>
            http.delete(`${base()}/${id}`).pipe(
              tapResponse({
                next: () => patchState(store, { materials: store.materials().filter((item) => item.id !== id) }),
                error: () => patchState(store, { error: 'We could not remove the material. Please try again.' }),
              }),
            ),
          ),
        ),
      ),
      markViewed: rxMethod<string>(
        pipe(
          filter((id) => !store.materials().find((item) => item.id === id)?.viewed),
          tap((id) =>
            patchState(store, {
              materials: store.materials().map((item) => (item.id === id ? { ...item, viewed: true } : item)),
            }),
          ),
          mergeMap((id) =>
            http.post(`${base()}/${id}/views`, {}).pipe(tapResponse({ next: () => undefined, error: () => undefined })),
          ),
        ),
      ),
      clearError: () => patchState(store, { error: '' }),
    };
  }),
);
