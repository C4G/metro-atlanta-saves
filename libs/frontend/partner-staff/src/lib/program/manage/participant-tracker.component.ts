import { HttpClient } from '@angular/common/http';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { DateInputComponent, SpinnerComponent } from '@mas/frontend-shared-components';
import { ParticipantCheckinView, ParticipantTrackerView } from '@mas/models';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { exhaustMap, mergeMap, pipe, switchMap, tap } from 'rxjs';
import { toDateInput } from '../monthly-progress/monthly-plan-editor.store';
import { CONTROL_SM, CONTROL_SOLID_SM, FIELD, LABEL } from '../ui/staff-ui';

type TrackerState = {
  base: string;
  tracker: ParticipantTrackerView | null;
  loading: boolean;
  pending: string[];
  saving: boolean;
  error: string;
};

export type CheckinDraft = { id: string | null; month: number; date: string; note: string };

export const checkinDate = (value: string) => new Date(`${value}T12:00:00`).toISOString();

export const workshopProgress = (tracker: ParticipantTrackerView | null) =>
  tracker ? `${tracker.workshops.filter(({ attendedAt }) => attendedAt).length} of ${tracker.workshops.length}` : '';

const initialState: TrackerState = { base: '', tracker: null, loading: false, pending: [], saving: false, error: '' };

const ParticipantTrackerStore = signalStore(
  withState(initialState),
  withMethods((store, http = inject(HttpClient), snackBar = inject(MatSnackBar)) => ({
    load: rxMethod<{ programId: string; userId: string }>(
      pipe(
        tap(({ programId, userId }) =>
          patchState(store, {
            base: `/api/users-on-programs/program/${programId}/participants/${userId}`,
            loading: true,
            tracker: null,
          }),
        ),
        switchMap(() =>
          http.get<ParticipantTrackerView>(`${store.base()}/tracker`).pipe(
            tapResponse({
              next: (tracker) => patchState(store, { tracker }),
              error: () => patchState(store, { error: 'We could not load workshops and check-ins.' }),
              finalize: () => patchState(store, { loading: false }),
            }),
          ),
        ),
      ),
    ),
    setAttendance: rxMethod<{ workshop: string; attended: boolean }>(
      pipe(
        tap(({ workshop }) => patchState(store, { pending: [...store.pending(), workshop] })),
        mergeMap((body) =>
          http.put<ParticipantTrackerView>(`${store.base()}/workshops`, body).pipe(
            tapResponse({
              next: (tracker) => patchState(store, { tracker }),
              error: () => snackBar.open('We could not update the workshop. Please try again.'),
              finalize: () => patchState(store, { pending: store.pending().filter((item) => item !== body.workshop) }),
            }),
          ),
        ),
      ),
    ),
    saveCheckin: rxMethod<{ draft: CheckinDraft; onSaved: () => void }>(
      pipe(
        tap(() => patchState(store, { saving: true })),
        exhaustMap(({ draft, onSaved }) => {
          const body = { month: draft.month, date: checkinDate(draft.date), note: draft.note.trim() };
          const request = draft.id
            ? http.patch<ParticipantCheckinView>(`${store.base()}/checkins/${draft.id}`, body)
            : http.post<ParticipantCheckinView>(`${store.base()}/checkins`, body);
          return request.pipe(
            tapResponse({
              next: (saved) => {
                const tracker = store.tracker();
                if (tracker) {
                  const checkins = [...tracker.checkins.filter(({ id }) => id !== saved.id), saved].sort(
                    (a, b) => a.month - b.month || a.date.localeCompare(b.date),
                  );
                  patchState(store, { tracker: { ...tracker, checkins } });
                }
                onSaved();
              },
              error: () => snackBar.open('We could not save the check-in. Please try again.'),
              finalize: () => patchState(store, { saving: false }),
            }),
          );
        }),
      ),
    ),
    removeCheckin: rxMethod<{ id: string; onRemoved: () => void }>(
      pipe(
        exhaustMap(({ id, onRemoved }) =>
          http.delete(`${store.base()}/checkins/${id}`).pipe(
            tapResponse({
              next: () => {
                const tracker = store.tracker();
                if (tracker)
                  patchState(store, {
                    tracker: { ...tracker, checkins: tracker.checkins.filter((item) => item.id !== id) },
                  });
                onRemoved();
              },
              error: () => snackBar.open('We could not remove the check-in. Please try again.'),
            }),
          ),
        ),
      ),
    ),
  })),
);

@Component({
  selector: 'mas-participant-tracker',
  imports: [DateInputComponent, DatePipe, MatIcon, NgTemplateOutlet, SpinnerComponent],
  providers: [ParticipantTrackerStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let tracker = store.tracker();
    <section class="flex flex-col gap-2.5 py-4" aria-labelledby="tracker-workshops-heading">
      <div class="flex items-baseline justify-between gap-2">
        <h3 id="tracker-workshops-heading" class="text-sm font-bold">Workshops</h3>
        <span class="text-xs text-ink-muted">{{ progress() }}</span>
      </div>
      @if (store.loading()) {
        <p class="flex items-center gap-2 text-xs text-ink-muted" role="status">
          <mas-spinner />
          Loading
        </p>
      } @else if (tracker?.workshops?.length) {
        <ul class="flex flex-col">
          @for (workshop of tracker!.workshops; track workshop.name) {
            @let saving = store.pending().includes(workshop.name);
            <li class="flex items-center gap-3 border-b border-outline/40 py-2 last:border-b-0">
              <label class="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  class="peer sr-only"
                  [checked]="!!workshop.attendedAt"
                  [disabled]="saving"
                  (change)="store.setAttendance({ workshop: workshop.name, attended: !workshop.attendedAt })"
                />
                <span
                  class="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 peer-focus-visible:ring-2 peer-focus-visible:ring-brand"
                  [class]="workshop.attendedAt ? 'border-brand bg-brand text-brand-on' : 'border-ink-muted/60'"
                  aria-hidden="true"
                >
                  @if (saving) {
                    <mas-spinner />
                  } @else if (workshop.attendedAt) {
                    <mat-icon class="!h-4 !w-4 !text-base !leading-none">check</mat-icon>
                  }
                </span>
                <span class="min-w-0 flex-1 truncate">{{ workshop.name }}</span>
              </label>
              <span class="whitespace-nowrap text-xs text-ink-muted">
                {{ workshop.attendedAt ? 'Attended ' + (workshop.attendedAt | date: 'MMM d') : 'Not yet' }}
              </span>
            </li>
          }
        </ul>
      } @else {
        <p class="text-xs text-ink-muted">This program has no workshops yet. Add them in Program settings → Details.</p>
      }
    </section>

    <section class="flex flex-col gap-2.5 py-4" aria-labelledby="tracker-checkins-heading">
      <div class="flex items-baseline justify-between gap-2">
        <h3 id="tracker-checkins-heading" class="text-sm font-bold">Check-ins</h3>
        <span class="text-xs text-ink-muted">With the coordinator{{ required() ? '' : ' · optional' }}</span>
      </div>
      @for (checkin of tracker?.checkins ?? []; track checkin.id) {
        @if (draft()?.id === checkin.id) {
          <ng-container [ngTemplateOutlet]="form" />
        } @else {
          <div
            class="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-0.5 border-b border-outline/40 py-2 text-sm last:border-b-0"
          >
            <span class="font-bold">Month {{ checkin.month }}</span>
            <span class="min-w-0">
              <span class="block text-xs text-ink-muted">
                {{ checkin.date | date: 'MMM d, y' }}{{ checkin.createdBy ? ' · ' + checkin.createdBy : '' }}
              </span>
              <span class="block break-words">{{ checkin.note }}</span>
            </span>
            <button
              type="button"
              [class]="controlSmClass"
              [attr.aria-label]="'Edit the Month ' + checkin.month + ' check-in'"
              (click)="edit(checkin)"
            >
              Edit
            </button>
          </div>
        }
      } @empty {
        @if (!draft()) {
          <p class="text-xs text-ink-muted">No check-ins yet.</p>
        }
      }
      @if (draft() && !draft()!.id) {
        <ng-container [ngTemplateOutlet]="form" />
      } @else if (!draft()) {
        <button type="button" [class]="controlSmClass + ' self-start'" (click)="add()">
          <mat-icon class="mas-icon-sm" aria-hidden="true">add</mat-icon>
          Add check-in
        </button>
      }
    </section>

    <ng-template #form>
      @let value = draft()!;
      <div class="flex flex-col gap-3 rounded-xl border border-brand/55 bg-surface-raised p-3.5">
        <div class="grid grid-cols-2 gap-3">
          <div class="flex flex-col gap-1.5">
            <label for="checkin-month" [class]="labelClass">Month</label>
            <select #month id="checkin-month" [class]="fieldClass" (change)="patch({ month: +month.value })">
              @for (option of monthOptions(); track option) {
                <option [value]="option" [selected]="option === value.month">Month {{ option }}</option>
              }
            </select>
          </div>
          <div class="flex flex-col gap-1.5">
            <label for="checkin-date" [class]="labelClass">Date</label>
            <mas-date-input inputId="checkin-date" [value]="value.date" (valueChange)="patch({ date: $event })" />
          </div>
        </div>
        <div class="flex flex-col gap-1.5">
          <label for="checkin-note" [class]="labelClass">Notes</label>
          <textarea
            #note
            id="checkin-note"
            rows="2"
            [class]="fieldClass + ' py-2'"
            [value]="value.note"
            placeholder="What you talked about and any next steps"
            (input)="patch({ note: note.value })"
          ></textarea>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2">
          @if (value.id) {
            <button type="button" [class]="controlSmClass + ' text-danger'" (click)="remove(value.id)">Remove</button>
          } @else {
            <span></span>
          }
          <span class="flex gap-2">
            <button type="button" [class]="controlSmClass" (click)="draft.set(null)">Cancel</button>
            <button
              type="button"
              [class]="solidSmClass"
              [disabled]="!value.note.trim() || !value.date || store.saving()"
              (click)="save()"
            >
              Save check-in
            </button>
          </span>
        </div>
      </div>
    </ng-template>
  `,
  host: { class: 'block' },
})
export class ParticipantTrackerComponent {
  readonly programId = input.required<string>();
  readonly userId = input.required<string>();
  readonly months = input.required<number>();
  readonly currentMonth = input(1);
  readonly required = input(true);
  readonly store = inject(ParticipantTrackerStore);
  readonly labelClass = LABEL;
  readonly fieldClass = FIELD;
  readonly controlSmClass = CONTROL_SM;
  readonly solidSmClass = CONTROL_SOLID_SM;
  readonly draft = signal<CheckinDraft | null>(null);
  readonly progress = computed(() => workshopProgress(this.store.tracker()));
  readonly monthOptions = computed(() => Array.from({ length: Math.max(this.months(), 1) }, (_, index) => index + 1));

  readonly loadEffect = effect(() => {
    const programId = this.programId();
    const userId = this.userId();
    untracked(() => this.store.load({ programId, userId }));
  });

  add(): void {
    this.draft.set({
      id: null,
      month: Math.min(this.currentMonth(), this.months()),
      date: toDateInput(new Date()),
      note: '',
    });
  }

  edit(checkin: ParticipantCheckinView): void {
    this.draft.set({ id: checkin.id, month: checkin.month, date: toDateInput(checkin.date), note: checkin.note });
  }

  patch(changes: Partial<CheckinDraft>): void {
    this.draft.update((draft) => (draft ? { ...draft, ...changes } : draft));
  }

  save(): void {
    const draft = this.draft();
    if (!draft) return;
    this.store.saveCheckin({ draft, onSaved: () => this.draft.set(null) });
  }

  remove(id: string): void {
    this.store.removeCheckin({ id, onRemoved: () => this.draft.set(null) });
  }
}
