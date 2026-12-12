import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { DateInputComponent, SpinnerComponent } from '@mas/frontend-shared-components';
import { ProgramSessionsStore } from '@mas/frontend-shared-data-access';
import {
  DEFAULT_SESSION_TIME_ZONE,
  ProgramSessionView,
  SaveProgramSession,
  SESSION_TIME_ZONES,
  sessionDateParts,
  sessionTimeLabel,
  zonedDateInput,
  zonedTimeInput,
} from '@mas/models';
import { CONTROL_SM, CONTROL_SOLID_SM, FIELD_TALL, LABEL, SEGMENT, SEGMENT_BUTTON } from '../ui/staff-ui';
import { TimeSelectComponent } from '../ui/time-select.component';

export type PlanSessionsMonth = { n: number; label: string; minDue: string; maxDue: string };

export type SessionDraft = Omit<SaveProgramSession, 'month' | 'place' | 'link'> & { place: string; link: string };

const REMINDERS = [
  { value: null, label: 'None' },
  { value: 1, label: '1 day before' },
  { value: 7, label: '7 days before' },
] as const;

const LINK = /^https:\/\/\S+$/i;

export const emptySessionDraft = (date: string, timeZone = DEFAULT_SESSION_TIME_ZONE): SessionDraft => ({
  name: '',
  date,
  startTime: '18:00',
  endTime: '19:30',
  timeZone,
  place: '',
  link: '',
  reminderDaysBefore: null,
});

export const draftFromSession = (session: ProgramSessionView): SessionDraft => ({
  name: session.name,
  date: zonedDateInput(session.startsAt, session.timeZone),
  startTime: zonedTimeInput(session.startsAt, session.timeZone),
  endTime: zonedTimeInput(session.endsAt, session.timeZone),
  timeZone: session.timeZone,
  place: session.place ?? '',
  link: session.link ?? '',
  reminderDaysBefore: session.reminderDaysBefore,
});

export const sessionDraftProblem = (draft: SessionDraft) =>
  !draft.name.trim()
    ? 'Give the session a name.'
    : !draft.date
      ? 'Choose the date.'
      : draft.endTime <= draft.startTime
        ? 'The session has to end after it starts.'
        : draft.link.trim() && !LINK.test(draft.link.trim())
          ? 'Online links start with https://'
          : '';

export const sessionRowMeta = (session: ProgramSessionView) => {
  const { weekday, month, day } = sessionDateParts(session.startsAt, session.timeZone);
  return [
    `${weekday}, ${month} ${day}`,
    sessionTimeLabel(session.startsAt, session.endsAt, session.timeZone),
    session.place,
  ]
    .filter(Boolean)
    .join(' · ');
};

@Component({
  selector: 'mas-plan-sessions',
  imports: [DateInputComponent, MatIcon, NgTemplateOutlet, SpinnerComponent, TimeSelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let current = month();
    <section class="flex flex-col gap-2" [attr.aria-labelledby]="'plan-sessions-heading-' + current.n">
      <div class="flex items-center justify-between gap-2">
        <h4 [id]="'plan-sessions-heading-' + current.n" class="flex items-center gap-1.5 text-sm font-bold">
          <mat-icon class="mas-icon-sm text-review-ink" aria-hidden="true">groups</mat-icon>
          Sessions
        </h4>
        <span class="text-xs font-bold text-ink-muted">
          {{ rows().length }} {{ rows().length === 1 ? 'session' : 'sessions' }}
        </span>
      </div>

      @for (row of rows(); track row.id) {
        @if (editingId() === row.id) {
          <ng-container [ngTemplateOutlet]="form" />
        } @else {
          <div class="flex items-center gap-2.5 rounded-xl border border-review/35 bg-review-soft/35 py-2 pl-2 pr-2">
            <span
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-review-soft text-review-ink"
              aria-hidden="true"
            >
              <mat-icon class="mas-icon-md">groups</mat-icon>
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-bold">{{ row.name }}</span>
              <span class="block text-xs text-ink-muted sm:truncate">{{ row.meta }}</span>
            </span>
            <span
              class="hidden shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold sm:inline-flex"
              [class]="
                row.link ? 'border-review/45 bg-review-soft text-review-ink' : 'border-ink-muted/45 text-ink-muted'
              "
            >
              <mat-icon class="mas-icon-sm" aria-hidden="true">{{ row.link ? 'videocam' : 'location_on' }}</mat-icon>
              {{ row.link ? 'Online link' : 'In person' }}
            </span>
            <button type="button" [class]="controlSmClass" [attr.aria-label]="'Edit ' + row.name" (click)="edit(row)">
              Edit
            </button>
          </div>
        }
      }

      @if (editingId() === 'new') {
        <ng-container [ngTemplateOutlet]="form" />
      } @else if (editingId() === null) {
        <button
          type="button"
          class="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-review/55 text-sm font-bold text-review-ink transition-colors hover:border-review hover:bg-review-soft/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          (click)="add()"
        >
          <mat-icon class="mas-icon-sm" aria-hidden="true">add</mat-icon>
          Add a session to {{ current.label }}
        </button>
      }
    </section>

    <ng-template #form>
      @let value = draft();
      <form
        class="overflow-hidden rounded-xl border border-review/55 bg-surface-raised"
        aria-labelledby="session-form-heading"
        (submit)="$event.preventDefault(); submit()"
        novalidate
      >
        <div class="flex items-center justify-between gap-3 border-b border-outline/55 py-2.5 pl-4 pr-2.5">
          <h5 id="session-form-heading" class="text-sm font-bold">
            {{ editingId() === 'new' ? 'New session for ' + current.label : 'Edit session' }}
          </h5>
          <button
            type="button"
            class="flex h-8 w-8 items-center justify-center rounded-lg border border-brand/25 text-ink-muted hover:border-brand/70 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            aria-label="Close without saving"
            (click)="cancel()"
          >
            <mat-icon class="mas-icon-sm" aria-hidden="true">close</mat-icon>
          </button>
        </div>
        <div class="flex flex-col gap-3 p-4">
          <div class="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div class="flex flex-col gap-1.5">
              <label for="session-name" [class]="labelClass">Session name</label>
              <input
                #name
                id="session-name"
                [class]="fieldClass"
                [value]="value.name"
                placeholder="For example Month 4 group check-in"
                (input)="patch({ name: name.value })"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="session-date" [class]="labelClass">Date</label>
              <mas-date-input
                inputId="session-date"
                [value]="value.date"
                [min]="current.minDue"
                [max]="current.maxDue"
                (valueChange)="patch({ date: $event })"
              />
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div class="flex flex-col gap-1.5">
              <label for="session-start" [class]="labelClass">Starts</label>
              <mas-time-select
                inputId="session-start"
                [tall]="true"
                [value]="value.startTime"
                (valueChange)="patch({ startTime: $event })"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="session-end" [class]="labelClass">Ends</label>
              <mas-time-select
                inputId="session-end"
                [tall]="true"
                [value]="value.endTime"
                [after]="value.startTime"
                (valueChange)="patch({ endTime: $event })"
              />
            </div>
            <div class="col-span-2 flex flex-col gap-1.5 sm:col-span-1">
              <label for="session-zone" [class]="labelClass">Time zone</label>
              <div class="relative">
                <select
                  #zone
                  id="session-zone"
                  [class]="selectClass"
                  [value]="value.timeZone"
                  (change)="patch({ timeZone: zone.value })"
                >
                  @for (option of zones; track option.value) {
                    <option [value]="option.value" [selected]="option.value === value.timeZone">
                      {{ option.label }}
                    </option>
                  }
                </select>
                <mat-icon
                  class="mas-icon-sm pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                >
                  expand_more
                </mat-icon>
              </div>
            </div>
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label for="session-place" [class]="labelClass">
                Place
                <span class="font-normal">(optional)</span>
              </label>
              <input
                #place
                id="session-place"
                [class]="fieldClass"
                [value]="value.place"
                placeholder="For example Westside Library, Room B"
                (input)="patch({ place: place.value })"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="session-link" [class]="labelClass">
                Online link
                <span class="font-normal">(optional)</span>
              </label>
              <input
                #link
                id="session-link"
                type="url"
                inputmode="url"
                [class]="fieldClass"
                [value]="value.link"
                placeholder="https://zoom.us/j/…"
                aria-describedby="session-link-hint"
                (input)="patch({ link: link.value })"
              />
            </div>
          </div>
          <p id="session-link-hint" class="-mt-1 text-xs text-ink-muted">
            Leave the link empty for in-person only. With a link, participants see a Join online button.
          </p>
          <div class="flex flex-col gap-1.5">
            <span id="session-reminder" [class]="labelClass">Email reminder</span>
            <div [class]="segmentClass + ' self-start max-sm:w-full'" role="group" aria-labelledby="session-reminder">
              @for (option of reminders; track option.label) {
                <button
                  type="button"
                  [class]="segmentButtonClass + ' max-sm:flex-1'"
                  [attr.aria-pressed]="value.reminderDaysBefore === option.value"
                  (click)="patch({ reminderDaysBefore: option.value })"
                >
                  {{ option.label }}
                </button>
              }
            </div>
          </div>
          @if (problem() || sessions.error()) {
            <p role="alert" class="text-xs font-bold text-danger">{{ problem() || sessions.error() }}</p>
          }
          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-outline/55 pt-3">
            @if (editingId() !== 'new') {
              <button
                type="button"
                [class]="controlSmClass + ' text-danger'"
                [disabled]="sessions.saving()"
                (click)="remove()"
              >
                <mat-icon class="mas-icon-sm" aria-hidden="true">delete</mat-icon>
                Remove session
              </button>
            } @else {
              <span></span>
            }
            <span class="flex gap-2">
              <button type="button" [class]="controlSmClass" (click)="cancel()">Cancel</button>
              <button type="submit" [class]="solidSmClass" [disabled]="sessions.saving()">
                @if (sessions.saving()) {
                  <mas-spinner />
                }
                {{ editingId() === 'new' ? 'Add session' : 'Save session' }}
              </button>
            </span>
          </div>
        </div>
      </form>
    </ng-template>
  `,
  host: { class: 'block' },
})
export class PlanSessionsComponent {
  readonly month = input.required<PlanSessionsMonth>();
  readonly defaultTimeZone = input(DEFAULT_SESSION_TIME_ZONE);
  readonly sessions = inject(ProgramSessionsStore);
  private readonly snackBar = inject(MatSnackBar);
  readonly zones = SESSION_TIME_ZONES;
  readonly reminders = REMINDERS;
  readonly labelClass = LABEL;
  readonly fieldClass = FIELD_TALL;
  readonly selectClass = `${FIELD_TALL} cursor-pointer appearance-none pr-9`;
  readonly segmentClass = SEGMENT;
  readonly segmentButtonClass = SEGMENT_BUTTON;
  readonly controlSmClass = CONTROL_SM;
  readonly solidSmClass = CONTROL_SOLID_SM;

  readonly editingId = signal<string | null>(null);
  readonly draft = signal<SessionDraft>(emptySessionDraft(''));
  readonly showProblem = signal(false);
  readonly problem = computed(() => (this.showProblem() ? sessionDraftProblem(this.draft()) : ''));
  readonly rows = computed(() =>
    (this.sessions.byMonth().get(this.month().n) ?? []).map((session) => ({
      ...session,
      meta: sessionRowMeta(session),
    })),
  );

  add(): void {
    this.sessions.clearError();
    this.showProblem.set(false);
    this.draft.set(emptySessionDraft(this.month().minDue, this.defaultTimeZone()));
    this.editingId.set('new');
  }

  edit(session: ProgramSessionView): void {
    this.sessions.clearError();
    this.showProblem.set(false);
    this.draft.set(draftFromSession(session));
    this.editingId.set(session.id);
  }

  patch(changes: Partial<SessionDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...changes }));
  }

  cancel(): void {
    this.editingId.set(null);
    this.sessions.clearError();
  }

  submit(): void {
    this.showProblem.set(true);
    const draft = this.draft();
    if (sessionDraftProblem(draft)) return;
    const id = this.editingId();
    this.sessions.save({
      id: id === 'new' ? null : id,
      session: {
        ...draft,
        month: this.month().n,
        name: draft.name.trim(),
        place: draft.place.trim() || null,
        link: draft.link.trim() || null,
      },
      onSaved: () => {
        this.editingId.set(null);
        this.snackBar.open(id === 'new' ? 'Session added' : 'Session saved');
      },
    });
  }

  remove(): void {
    const id = this.editingId();
    if (!id || id === 'new') return;
    this.sessions.remove({
      id,
      onRemoved: () => {
        this.editingId.set(null);
        this.snackBar.open('Session removed');
      },
    });
  }
}
