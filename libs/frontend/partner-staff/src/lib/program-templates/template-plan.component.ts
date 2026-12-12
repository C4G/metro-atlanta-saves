import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, LOCALE_ID, output, signal } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { formatDate } from '@angular/common';
import {
  addDays,
  daysBetween,
  DEFAULT_SESSION_TIME_ZONE,
  MonthDates,
  SESSION_TIME_ZONES,
  TemplateSession,
  TemplateTask,
} from '@mas/models';
import { DateInputComponent } from '@mas/frontend-shared-components';
import { CONTROL_SM, CONTROL_SOLID_SM, FIELD, LABEL, SEGMENT, SEGMENT_BUTTON } from '../program/ui/staff-ui';
import { TimeSelectComponent } from '../program/ui/time-select.component';

export type TemplatePlan = { tasks: TemplateTask[]; sessions: TemplateSession[] };

type Editing = { kind: 'task' | 'session'; index: number | null } | null;

const LINK = /^https:\/\/\S+$/i;

export const dueDayLabel = (day: number | null) => (day ? `Due day ${day} of the month` : 'No due date');

export const clock = (time: string) => {
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
};

export const sessionDateIso = (dates: MonthDates[], month: number, day: number) => {
  const range = dates[month - 1];
  return range ? addDays(range.start, day - 1) : null;
};

export const sessionDayFor = (dates: MonthDates[], month: number, iso: string) => {
  const range = dates[month - 1];
  return range && iso ? Math.min(31, Math.max(1, daysBetween(range.start, iso) + 1)) : null;
};

export const sessionDateRange = (dates: MonthDates[], month: number) => {
  const range = dates[month - 1];
  if (!range) return null;
  const last = addDays(range.start, 30);
  return { min: range.start, max: range.end < last ? range.end : last };
};

export const templateSessionMeta = (session: TemplateSession, dateLabel = '') =>
  [
    dateLabel || `Day ${session.day}`,
    `${clock(session.startTime)}–${clock(session.endTime)} ${SESSION_TIME_ZONES.find(({ value }) => value === session.timeZone)?.label ?? ''}`.trim(),
    session.place,
    session.link ? 'Online link' : 'In person',
  ]
    .filter(Boolean)
    .join(' · ');

const blankTask = (month: number): TemplateTask => ({
  month,
  name: '',
  dueDay: null,
  reminderDaysBefore: null,
  requiresReview: true,
  educationalContentId: null,
});

export const blankSession = (month: number): TemplateSession => ({
  month,
  name: '',
  day: 1,
  startTime: '18:00',
  endTime: '19:30',
  timeZone: DEFAULT_SESSION_TIME_ZONE,
  place: null,
  link: null,
  reminderDaysBefore: null,
});

export const sessionProblem = (session: TemplateSession) =>
  !session.name.trim()
    ? 'Give the session a name.'
    : session.endTime <= session.startTime
      ? 'The session has to end after it starts.'
      : session.link && !LINK.test(session.link)
        ? 'Online links start with https://'
        : '';

@Component({
  selector: 'mas-template-plan',
  imports: [DateInputComponent, MatIcon, NgTemplateOutlet, TimeSelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-3">
      <div class="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]" role="tablist" aria-label="Months">
        @for (month of monthList(); track month) {
          <button
            type="button"
            role="tab"
            class="min-h-10 min-w-24 shrink-0 rounded-xl border px-2 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand"
            [class]="
              month === selected()
                ? 'border-brand bg-surface-raised text-brand-strong ring-1 ring-inset ring-brand'
                : 'border-brand/25 bg-surface-raised/70 text-ink-muted hover:border-brand/70'
            "
            [attr.aria-selected]="month === selected()"
            (click)="select(month)"
          >
            Month {{ month }}
          </button>
        }
      </div>

      <section class="flex flex-col gap-2" aria-labelledby="template-sessions-heading">
        <div class="flex items-center justify-between gap-2">
          <h4 id="template-sessions-heading" class="flex items-center gap-1.5 text-sm font-bold">
            <mat-icon class="mas-icon-sm text-review-ink" aria-hidden="true">groups</mat-icon>
            Sessions
          </h4>
          <span class="text-xs font-bold text-ink-muted">
            {{ monthSessions().length }} {{ monthSessions().length === 1 ? 'session' : 'sessions' }}
          </span>
        </div>
        @for (item of monthSessions(); track item.index) {
          @if (editing()?.kind === 'session' && editing()?.index === item.index) {
            <ng-container [ngTemplateOutlet]="sessionForm" />
          } @else {
            <div class="flex items-center gap-2.5 rounded-xl border border-review/35 bg-review-soft/35 py-2 pl-2 pr-2">
              <span
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-review-soft text-review-ink"
                aria-hidden="true"
              >
                <mat-icon class="mas-icon-md">groups</mat-icon>
              </span>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-bold">{{ item.session.name }}</span>
                <span class="block text-xs text-ink-muted">
                  {{ sessionMeta(item.session, sessionDateLabel(item.session)) }}
                </span>
              </span>
              <button
                type="button"
                [class]="controlSmClass"
                [attr.aria-label]="'Edit ' + item.session.name"
                (click)="editSession(item.index)"
              >
                Edit
              </button>
            </div>
          }
        }
        @if (editing()?.kind === 'session' && editing()?.index === null) {
          <ng-container [ngTemplateOutlet]="sessionForm" />
        } @else {
          <button
            type="button"
            class="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-review/55 text-sm font-bold text-review-ink hover:border-review hover:bg-review-soft/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            (click)="editSession(null)"
          >
            <mat-icon class="mas-icon-sm" aria-hidden="true">add</mat-icon>
            Add a session to Month {{ selected() }}
          </button>
        }
      </section>

      <section class="mt-1 flex flex-col gap-2" aria-labelledby="template-tasks-heading">
        <div class="flex items-center justify-between gap-2">
          <h4 id="template-tasks-heading" class="flex items-center gap-1.5 text-sm font-bold">
            <mat-icon class="mas-icon-sm text-brand-strong" aria-hidden="true">task_alt</mat-icon>
            Tasks
          </h4>
          <span class="text-xs font-bold text-ink-muted">
            {{ monthTasks().length }} {{ monthTasks().length === 1 ? 'task' : 'tasks' }}
          </span>
        </div>
        @for (item of monthTasks(); track item.index) {
          @if (editing()?.kind === 'task' && editing()?.index === item.index) {
            <ng-container [ngTemplateOutlet]="taskForm" />
          } @else {
            <div
              class="flex items-center gap-2.5 rounded-xl border border-brand/25 bg-surface-raised/70 py-2 pl-3.5 pr-2"
            >
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-bold">{{ item.task.name }}</span>
                <span class="block text-xs text-ink-muted">
                  {{ dueLabel(item.task.dueDay) }}{{ item.task.requiresReview ? '' : ' · No review' }}
                </span>
              </span>
              <button
                type="button"
                [class]="controlSmClass"
                [attr.aria-label]="'Edit ' + item.task.name"
                (click)="editTask(item.index)"
              >
                Edit
              </button>
            </div>
          }
        } @empty {
          @if (editing()?.kind !== 'task') {
            <p class="rounded-xl border border-dashed border-outline p-4 text-center text-sm text-ink-muted">
              No tasks in Month {{ selected() }} yet.
            </p>
          }
        }
        @if (editing()?.kind === 'task' && editing()?.index === null) {
          <ng-container [ngTemplateOutlet]="taskForm" />
        } @else {
          <button
            type="button"
            class="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-brand/55 text-sm font-bold text-brand-strong hover:border-brand hover:bg-brand-soft/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            (click)="editTask(null)"
          >
            <mat-icon class="mas-icon-sm" aria-hidden="true">add</mat-icon>
            Add a task to Month {{ selected() }}
          </button>
        }
      </section>
      <p class="text-xs text-ink-muted">
        Days are counted from the start of each program month. A program made from this template turns them into real
        dates from its start date.
      </p>
    </div>

    <ng-template #taskForm>
      @let task = taskDraft();
      <div class="overflow-hidden rounded-xl border border-brand/55 bg-surface-raised">
        <div class="flex flex-col gap-3 p-4">
          <div class="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div class="flex flex-col gap-1.5">
              <label for="template-task-name" [class]="labelClass">Task name</label>
              <input
                #taskName
                id="template-task-name"
                [class]="fieldClass"
                [value]="task.name"
                (input)="patchTask({ name: taskName.value })"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="template-task-day" [class]="labelClass">
                Due day
                <span class="font-normal">(optional)</span>
              </label>
              <input
                #taskDay
                id="template-task-day"
                type="number"
                min="1"
                max="31"
                [class]="fieldClass"
                [value]="task.dueDay ?? ''"
                (input)="
                  patchTask({
                    dueDay: day(taskDay.value),
                    reminderDaysBefore: day(taskDay.value) ? task.reminderDaysBefore : null,
                  })
                "
              />
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div [class]="segmentClass" role="group" aria-label="Email reminder">
              @for (option of reminders; track option.label) {
                <button
                  type="button"
                  [class]="segmentButtonClass"
                  [attr.aria-pressed]="task.reminderDaysBefore === option.value"
                  [disabled]="!task.dueDay && option.value !== null"
                  (click)="patchTask({ reminderDaysBefore: option.value })"
                >
                  {{ option.label }}
                </button>
              }
            </div>
            <label class="inline-flex cursor-pointer items-center gap-2 text-sm font-bold">
              <input
                type="checkbox"
                class="h-4 w-4 accent-brand"
                [checked]="task.requiresReview"
                (change)="patchTask({ requiresReview: !task.requiresReview })"
              />
              Require review
            </label>
          </div>
          <ng-container
            [ngTemplateOutlet]="formActions"
            [ngTemplateOutletContext]="{ problem: task.name.trim() ? '' : 'Give the task a name.' }"
          />
        </div>
      </div>
    </ng-template>

    <ng-template #sessionForm>
      @let session = sessionDraft();
      <div class="overflow-hidden rounded-xl border border-review/55 bg-surface-raised">
        <div class="flex flex-col gap-3 p-4">
          <div class="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div class="flex flex-col gap-1.5">
              <label for="template-session-name" [class]="labelClass">Session name</label>
              <input
                #sessionName
                id="template-session-name"
                [class]="fieldClass"
                [value]="session.name"
                (input)="patchSession({ name: sessionName.value })"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              @if (sessionRange(); as range) {
                <label for="template-session-day" [class]="labelClass">Date</label>
                <mas-date-input
                  inputId="template-session-day"
                  [clearable]="false"
                  [min]="range.min"
                  [max]="range.max"
                  [value]="sessionIso() ?? ''"
                  (valueChange)="pickSessionDate($event)"
                />
              } @else {
                <label for="template-session-day" [class]="labelClass">Day of the month</label>
                <input
                  #sessionDay
                  id="template-session-day"
                  type="number"
                  min="1"
                  max="31"
                  [class]="fieldClass"
                  [value]="session.day"
                  aria-describedby="template-session-day-hint"
                  (input)="patchSession({ day: day(sessionDay.value) ?? 1 })"
                />
                <p id="template-session-day-hint" class="text-xs text-ink-muted">
                  Add a start date on the Setup tab to pick from a calendar.
                </p>
              }
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div class="flex flex-col gap-1.5">
              <label for="template-session-start" [class]="labelClass">Starts</label>
              <mas-time-select
                inputId="template-session-start"
                [value]="session.startTime"
                (valueChange)="patchSession({ startTime: $event })"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="template-session-end" [class]="labelClass">Ends</label>
              <mas-time-select
                inputId="template-session-end"
                [value]="session.endTime"
                [after]="session.startTime"
                (valueChange)="patchSession({ endTime: $event })"
              />
            </div>
            <div class="col-span-2 flex flex-col gap-1.5 sm:col-span-1">
              <label for="template-session-zone" [class]="labelClass">Time zone</label>
              <div class="relative">
                <select
                  #zone
                  id="template-session-zone"
                  [class]="selectClass"
                  (change)="patchSession({ timeZone: zone.value })"
                >
                  @for (option of zones; track option.value) {
                    <option [value]="option.value" [selected]="option.value === session.timeZone">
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
              <label for="template-session-place" [class]="labelClass">
                Place
                <span class="font-normal">(optional)</span>
              </label>
              <input
                #place
                id="template-session-place"
                [class]="fieldClass"
                [value]="session.place ?? ''"
                (input)="patchSession({ place: place.value || null })"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="template-session-link" [class]="labelClass">
                Online link
                <span class="font-normal">(optional)</span>
              </label>
              <input
                #link
                id="template-session-link"
                type="url"
                [class]="fieldClass"
                placeholder="https://"
                [value]="session.link ?? ''"
                (input)="patchSession({ link: link.value.trim() || null })"
              />
            </div>
          </div>
          <div [class]="segmentClass + ' self-start'" role="group" aria-label="Email reminder">
            @for (option of reminders; track option.label) {
              <button
                type="button"
                [class]="segmentButtonClass"
                [attr.aria-pressed]="session.reminderDaysBefore === option.value"
                (click)="patchSession({ reminderDaysBefore: option.value })"
              >
                {{ option.label }}
              </button>
            }
          </div>
          <ng-container [ngTemplateOutlet]="formActions" [ngTemplateOutletContext]="{ problem: problem(session) }" />
        </div>
      </div>
    </ng-template>

    <ng-template #formActions let-problem="problem">
      @if (showProblem() && problem) {
        <p role="alert" class="text-xs font-bold text-danger">{{ problem }}</p>
      }
      <div class="flex flex-wrap items-center justify-between gap-2 border-t border-outline/55 pt-3">
        @if (editing()?.index !== null) {
          <button type="button" [class]="controlSmClass + ' text-danger'" (click)="removeEditing()">
            <mat-icon class="mas-icon-sm" aria-hidden="true">delete</mat-icon>
            Remove
          </button>
        } @else {
          <span></span>
        }
        <span class="flex gap-2">
          <button type="button" [class]="controlSmClass" (click)="editing.set(null)">Cancel</button>
          <button type="button" [class]="solidSmClass" (click)="commit()">
            {{ editing()?.index === null ? 'Add' : 'Done' }}
          </button>
        </span>
      </div>
    </ng-template>
  `,
  host: { class: 'block' },
})
export class TemplatePlanComponent {
  readonly months = input.required<number>();
  readonly dates = input<MonthDates[]>([]);
  private readonly locale = inject(LOCALE_ID);
  readonly value = input.required<TemplatePlan>();
  readonly valueChange = output<TemplatePlan>();
  readonly zones = SESSION_TIME_ZONES;
  readonly reminders = [
    { value: null, label: 'No reminder' },
    { value: 1, label: '1 day before' },
    { value: 7, label: '7 days before' },
  ];
  readonly labelClass = LABEL;
  readonly fieldClass = FIELD;
  readonly selectClass = `${FIELD} cursor-pointer appearance-none pr-9`;
  readonly controlSmClass = CONTROL_SM;
  readonly solidSmClass = CONTROL_SOLID_SM;
  readonly segmentClass = SEGMENT + ' flex-wrap';
  readonly segmentButtonClass = SEGMENT_BUTTON + ' disabled:opacity-40';
  readonly dueLabel = dueDayLabel;
  readonly sessionMeta = templateSessionMeta;
  readonly problem = sessionProblem;

  readonly selected = signal(1);
  readonly editing = signal<Editing>(null);
  readonly showProblem = signal(false);
  readonly taskDraft = signal<TemplateTask>(blankTask(1));
  readonly sessionDraft = signal<TemplateSession>(blankSession(1));
  readonly sessionRange = computed(() => sessionDateRange(this.dates(), this.sessionDraft().month));
  readonly sessionIso = computed(() =>
    sessionDateIso(this.dates(), this.sessionDraft().month, this.sessionDraft().day),
  );
  readonly monthList = computed(() => Array.from({ length: this.months() }, (_, index) => index + 1));
  readonly monthTasks = computed(() =>
    this.value()
      .tasks.map((task, index) => ({ task, index }))
      .filter(({ task }) => task.month === Math.min(this.selected(), this.months())),
  );
  readonly monthSessions = computed(() =>
    this.value()
      .sessions.map((session, index) => ({ session, index }))
      .filter(({ session }) => session.month === Math.min(this.selected(), this.months())),
  );

  patchTask(changes: Partial<TemplateTask>): void {
    this.taskDraft.update((task) => ({ ...task, ...changes }));
  }

  pickSessionDate(iso: string): void {
    const day = sessionDayFor(this.dates(), this.sessionDraft().month, iso);
    if (day) this.patchSession({ day });
  }

  sessionDateLabel(session: TemplateSession): string {
    const iso = sessionDateIso(this.dates(), session.month, session.day);
    return iso ? formatDate(`${iso}T12:00`, 'MMM d, y', this.locale) : '';
  }

  patchSession(changes: Partial<TemplateSession>): void {
    this.sessionDraft.update((session) => ({ ...session, ...changes }));
  }

  day(value: string): number | null {
    const number = Math.round(Number(value));
    return number >= 1 && number <= 31 ? number : null;
  }

  select(month: number): void {
    this.selected.set(month);
    this.editing.set(null);
  }

  editTask(index: number | null): void {
    this.showProblem.set(false);
    this.taskDraft.set(index === null ? blankTask(this.selected()) : { ...this.value().tasks[index] });
    this.editing.set({ kind: 'task', index });
  }

  editSession(index: number | null): void {
    this.showProblem.set(false);
    this.sessionDraft.set(index === null ? blankSession(this.selected()) : { ...this.value().sessions[index] });
    this.editing.set({ kind: 'session', index });
  }

  commit(): void {
    const editing = this.editing();
    if (!editing) return;
    this.showProblem.set(true);
    const plan = this.value();
    if (editing.kind === 'task') {
      const task = { ...this.taskDraft(), name: this.taskDraft().name.trim() };
      if (!task.name) return;
      const tasks =
        editing.index === null
          ? [...plan.tasks, task]
          : plan.tasks.map((item, index) => (index === editing.index ? task : item));
      this.valueChange.emit({ ...plan, tasks });
    } else {
      const session = { ...this.sessionDraft(), name: this.sessionDraft().name.trim() };
      if (sessionProblem(session)) return;
      const sessions =
        editing.index === null
          ? [...plan.sessions, session]
          : plan.sessions.map((item, index) => (index === editing.index ? session : item));
      this.valueChange.emit({ ...plan, sessions });
    }
    this.editing.set(null);
  }

  removeEditing(): void {
    const editing = this.editing();
    if (!editing || editing.index === null) return;
    const plan = this.value();
    this.valueChange.emit(
      editing.kind === 'task'
        ? { ...plan, tasks: plan.tasks.filter((_, index) => index !== editing.index) }
        : { ...plan, sessions: plan.sessions.filter((_, index) => index !== editing.index) },
    );
    this.editing.set(null);
  }
}
