import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { Router } from '@angular/router';
import { AuthStore } from '@mas/frontend-shared-auth';
import { SpinnerComponent } from '@mas/frontend-shared-components';
import { PartnersStore, ProgramsStore, ProgramTemplatesStore } from '@mas/frontend-shared-data-access';
import {
  copySetup,
  DEFAULT_PROGRAM_MONTHS,
  DEFAULT_PROGRAM_SETUP,
  payoutCountLabel,
  ProgramSetup,
  ProgramTemplateView,
} from '@mas/models';
import {
  ProgramDates,
  ProgramDatesEditorComponent,
  programDatesFor,
  programDatesProblem,
} from '../../program/setup/program-dates-editor.component';
import { SetupEditorComponent } from '../../program/setup/setup-editor.component';
import { SetupSummaryComponent } from '../../program/setup/setup-summary.component';
import { WorkshopsEditorComponent } from '../../program/setup/workshops-editor.component';
import { CONTROL, CONTROL_SOLID, FIELD, LABEL } from '../../program/ui/staff-ui';
import { WindowFrameComponent } from '../../program/ui/window-frame.component';

export type NewProgramStep = 'start' | 'setup' | 'details';

const STEPS: { key: NewProgramStep; label: string }[] = [
  { key: 'start', label: 'Start' },
  { key: 'setup', label: 'Setup' },
  { key: 'details', label: 'Details' },
];

export const templateMeta = (template: ProgramTemplateView) =>
  [
    template.setup.savingsRule === 'monthly'
      ? `$${template.setup.savingsAmount} a month`
      : `$${template.setup.savingsAmount} by the end`,
    template.setup.creditScore ? 'credit score' : 'no credit score',
    payoutCountLabel(template.setup),
    `${template.months} months`,
  ].join(' · ');

export const usageLabel = (count: number) =>
  count ? `Used by ${count} ${count === 1 ? 'program' : 'programs'}` : 'Not used yet';

export const programEndLabel = (start: string, months: number, locale: string) => {
  if (!start) return '';
  const [year, month, day] = start.split('-').map(Number);
  return `Ends ${formatDate(new Date(year, month - 1 + months, day - 1), 'MMM d, y', locale)}`;
};

@Component({
  selector: 'mas-new-program-dialog',
  imports: [
    MatIcon,
    ProgramDatesEditorComponent,
    SetupEditorComponent,
    SetupSummaryComponent,
    SpinnerComponent,
    WindowFrameComponent,
    WorkshopsEditorComponent,
  ],
  providers: [ProgramTemplatesStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mas-window-frame heading="New program" headingId="new-program-heading" [busy]="programs.programSaving()">
      <ol
        windowActions
        class="flex items-center gap-1.5 text-xs font-bold text-ink-muted max-sm:order-last max-sm:w-full"
        aria-label="Steps"
      >
        @for (item of steps; track item.key; let index = $index) {
          @let state = stepState(item.key);
          <li class="flex items-center gap-1.5" [attr.aria-current]="state === 'on' ? 'step' : null">
            <span
              class="flex h-6 w-6 items-center justify-center rounded-full border text-[0.6875rem]"
              [class]="
                state === 'on'
                  ? 'border-brand-strong bg-brand-strong text-brand-on'
                  : state === 'done'
                    ? 'border-transparent bg-brand-soft text-brand-strong'
                    : 'border-outline'
              "
              aria-hidden="true"
            >
              @if (state === 'done') {
                <mat-icon class="!h-3.5 !w-3.5 !text-sm !leading-none">check</mat-icon>
              } @else {
                {{ index + 1 }}
              }
            </span>
            <span [class.text-brand-strong]="state === 'on'">{{ item.label }}</span>
            @if (!$last) {
              <span class="mx-0.5 h-px w-3 bg-outline" aria-hidden="true"></span>
            }
          </li>
        }
      </ol>

      <div class="flex flex-col gap-3.5 p-4 sm:p-5">
        @switch (step()) {
          @case ('start') {
            @if (!isAdmin()) {
              <p class="text-sm text-ink-muted">
                Choose a template. The new program copies its setup, details, workshops, tasks and sessions.
              </p>
            } @else {
              <div class="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="How to start">
                <button
                  type="button"
                  role="radio"
                  [class]="startCard"
                  [attr.aria-checked]="mode() === 'blank'"
                  (click)="mode.set('blank')"
                >
                  <span class="flex items-center gap-2 text-base font-bold">
                    <mat-icon aria-hidden="true">edit_note</mat-icon>
                    Start blank
                  </span>
                  <span class="text-xs text-ink-muted">Credit score is on; everything else uses simple defaults.</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  [class]="startCard"
                  [attr.aria-checked]="mode() === 'template'"
                  (click)="mode.set('template')"
                >
                  <span class="flex items-center gap-2 text-base font-bold">
                    <mat-icon aria-hidden="true">layers</mat-icon>
                    Start from a template
                  </span>
                  <span class="text-xs text-ink-muted">Copies its setup, details, workshops, tasks and sessions.</span>
                </button>
              </div>
            }
            @if (mode() === 'template') {
              @if (templates.loading() && !templates.loaded()) {
                <p class="flex items-center gap-2 text-sm text-ink-muted" role="status">
                  <mas-spinner />
                  Loading templates
                </p>
              } @else if (templates.templates().length) {
                <ul class="flex flex-col gap-2" role="radiogroup" aria-label="Templates">
                  @for (template of templates.templates(); track template.id) {
                    <li>
                      <button
                        type="button"
                        role="radio"
                        class="grid w-full grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-3 rounded-xl border bg-surface-raised/70 px-3 py-2.5 text-left transition-colors hover:border-brand/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand sm:grid-cols-[2.5rem_minmax(0,1fr)_auto]"
                        [class]="
                          templateId() === template.id ? 'border-brand ring-1 ring-inset ring-brand' : 'border-brand/25'
                        "
                        [attr.aria-checked]="templateId() === template.id"
                        (click)="pick(template)"
                      >
                        <span
                          class="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft/80 text-brand-strong"
                          aria-hidden="true"
                        >
                          <mat-icon>layers</mat-icon>
                        </span>
                        <span class="min-w-0">
                          <span class="block truncate text-sm font-bold">{{ template.name }}</span>
                          <span class="block truncate text-xs text-ink-muted">{{ meta(template) }}</span>
                        </span>
                        <span class="col-start-2 text-xs text-ink-muted sm:col-start-auto">
                          {{ usage(template.usedBy) }}
                        </span>
                      </button>
                    </li>
                  }
                </ul>
              } @else {
                <div
                  class="flex flex-col items-center gap-2 rounded-xl border border-dashed border-outline px-4 py-7 text-center"
                >
                  <mat-icon class="!h-8 !w-8 !text-[2rem] text-ink-subtle" aria-hidden="true">layers</mat-icon>
                  <p class="text-sm font-bold">No templates yet</p>
                  @if (isAdmin()) {
                    <p class="max-w-md text-sm text-ink-muted">
                      Templates are saved from a program’s Setup tab, or created in Admin settings → Program templates.
                      Start blank for now, then save this program as a template when it’s ready.
                    </p>
                    <button type="button" [class]="solidClass + ' mt-1'" (click)="mode.set('blank')">
                      Start blank instead
                    </button>
                  } @else {
                    <p class="max-w-md text-sm text-ink-muted">
                      New programs start from a template, and only admins can create templates. Ask an admin to add one.
                    </p>
                  }
                </div>
              }
            }
          }
          @case ('setup') {
            @if (chosenTemplate(); as template) {
              <p class="flex items-start gap-2 rounded-xl border border-brand/40 bg-brand-soft/35 px-3 py-2.5 text-sm">
                <mat-icon class="mas-icon-sm shrink-0 text-brand-strong" aria-hidden="true">layers</mat-icon>
                <span>
                  Filled in from
                  <b>{{ template.name }}</b>
                  .
                  {{
                    isAdmin()
                      ? 'Changes here apply to this program only.'
                      : 'Choose this program’s dates. The setup stays as the template has it.'
                  }}
                </span>
              </p>
            }
            @if (isAdmin()) {
              <mas-setup-editor [value]="setup()" [months]="dates().months" (valueChange)="setup.set($event)">
                <mas-program-dates-editor
                  setupDates
                  idPrefix="new-program"
                  [value]="dates()"
                  (valueChange)="setDates($event)"
                />
              </mas-setup-editor>
            } @else {
              <section
                class="rounded-2xl border border-outline/60 bg-surface-raised/50 px-4 pb-1 pt-3.5 sm:px-5"
                aria-labelledby="new-program-dates-heading"
              >
                <h3
                  id="new-program-dates-heading"
                  class="flex items-center gap-2 border-b border-outline/60 pb-3 text-sm font-bold text-brand-strong"
                >
                  <mat-icon class="mas-icon-sm" aria-hidden="true">calendar_month</mat-icon>
                  Dates
                </h3>
                <mas-program-dates-editor idPrefix="new-program" [value]="dates()" (valueChange)="setDates($event)" />
              </section>
              <section
                class="rounded-2xl border border-outline/60 bg-surface-raised/50 px-4 pb-1 pt-3.5 sm:px-5"
                aria-labelledby="new-program-setup-heading"
              >
                <h3
                  id="new-program-setup-heading"
                  class="flex items-center gap-2 border-b border-outline/60 pb-3 text-sm font-bold text-brand-strong"
                >
                  <mat-icon class="mas-icon-sm" aria-hidden="true">lock</mat-icon>
                  Setup from the template
                </h3>
                <p class="pt-3 text-xs text-ink-muted">Only admins can change the setup.</p>
                <mas-setup-summary [setup]="setup()" [months]="dates().months" />
              </section>
            }
            @if (showProblem() && datesProblem()) {
              <p role="alert" class="text-xs font-bold text-danger">{{ datesProblem() }}</p>
            }
          }
          @case ('details') {
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="flex flex-col gap-1.5">
                <label for="new-program-name" [class]="labelClass">Program name</label>
                <input
                  #name
                  id="new-program-name"
                  [class]="fieldClass"
                  [value]="programName()"
                  placeholder="For example FAC · Spring 2027"
                  (input)="programName.set(name.value)"
                />
              </div>
              @if (isAdmin()) {
                <div class="flex flex-col gap-1.5">
                  <label for="new-program-partner" [class]="labelClass">Partner</label>
                  <span class="relative block">
                    <select
                      #partner
                      id="new-program-partner"
                      [class]="fieldClass + ' cursor-pointer appearance-none pr-9'"
                      (change)="partnerId.set(partner.value)"
                    >
                      <option value="" [selected]="!partnerId()">Choose a partner</option>
                      @for (item of partners.partners(); track item.id) {
                        <option [value]="item.id" [selected]="item.id === partnerId()">{{ item.name }}</option>
                      }
                    </select>
                    <mat-icon
                      class="mas-icon-sm pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted"
                      aria-hidden="true"
                    >
                      expand_more
                    </mat-icon>
                  </span>
                </div>
              }
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="new-program-description" [class]="labelClass">
                Description
                <span class="font-normal">(optional)</span>
              </label>
              <textarea
                #description
                id="new-program-description"
                rows="3"
                [class]="fieldClass + ' py-2'"
                placeholder="What participants will learn and do"
                [value]="programDescription()"
                (input)="programDescription.set(description.value)"
              ></textarea>
            </div>
            <div class="flex flex-col gap-1.5">
              <span id="new-program-workshops" [class]="labelClass">Workshops</span>
              <mas-workshops-editor
                labelledBy="new-program-workshops"
                [value]="workshops()"
                (valueChange)="workshops.set($event)"
              />
            </div>
            @if (showProblem() && problem()) {
              <p role="alert" class="text-xs font-bold text-danger">{{ problem() }}</p>
            }
          }
        }
      </div>

      @if (step() === 'start') {
        <button windowFooter type="button" [class]="controlClass" (click)="dialogRef.close()">Cancel</button>
      } @else {
        <button windowFooter type="button" [class]="controlClass" (click)="back()">Back</button>
      }
      @if (step() === 'details') {
        <button
          windowFooter
          type="button"
          [class]="solidClass"
          [disabled]="programs.programSaving()"
          (click)="create()"
        >
          @if (programs.programSaving()) {
            <mas-spinner />
          }
          Create program
        </button>
      } @else {
        <button windowFooter type="button" [class]="solidClass" [disabled]="!canContinue()" (click)="next()">
          Continue
        </button>
      }
    </mas-window-frame>
  `,
})
export class NewProgramDialogComponent {
  readonly dialogRef = inject(MatDialogRef<NewProgramDialogComponent>);
  readonly programs = inject(ProgramsStore);
  readonly partners = inject(PartnersStore);
  readonly templates = inject(ProgramTemplatesStore);
  private readonly auth = inject(AuthStore);
  readonly isAdmin = this.auth.isAdmin;
  private readonly router = inject(Router);
  readonly steps = STEPS;
  readonly labelClass = LABEL;
  readonly fieldClass = FIELD;
  readonly controlClass = CONTROL;
  readonly solidClass = CONTROL_SOLID;
  readonly startCard =
    'flex flex-col items-start gap-1.5 rounded-2xl border bg-surface-raised/70 p-4 text-left transition-colors hover:border-brand/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand aria-checked:border-brand aria-checked:ring-1 aria-checked:ring-inset aria-checked:ring-brand border-outline';
  readonly meta = templateMeta;
  readonly usage = usageLabel;

  readonly step = signal<NewProgramStep>('start');
  readonly mode = signal<'blank' | 'template'>(this.auth.isAdmin() ? 'blank' : 'template');
  readonly templateId = signal<string | null>(null);
  readonly setup = signal<ProgramSetup>({ ...DEFAULT_PROGRAM_SETUP });
  readonly dates = signal<ProgramDates>({ startDate: '', months: DEFAULT_PROGRAM_MONTHS, customDates: null });
  readonly workshops = signal<string[]>([]);
  readonly programName = signal('');
  readonly programDescription = signal('');
  readonly partnerId = signal(this.auth.isAdmin() ? '' : (this.auth.user()?.partnerId ?? ''));
  readonly showProblem = signal(false);

  readonly chosenTemplate = computed(() =>
    this.mode() === 'template' ? (this.templates.templates().find(({ id }) => id === this.templateId()) ?? null) : null,
  );
  readonly canContinue = computed(() => this.step() !== 'start' || this.mode() === 'blank' || !!this.chosenTemplate());
  readonly datesProblem = computed(() => programDatesProblem(this.dates()));
  readonly problem = computed(() =>
    !this.programName().trim()
      ? 'Give the program a name.'
      : !this.partnerId()
        ? 'Choose the partner who runs it.'
        : '',
  );

  constructor() {
    this.templates.load();
    if (this.isAdmin() && !this.partners.partners().length) this.partners.getPartners();
  }

  stepState(key: NewProgramStep): 'on' | 'done' | 'todo' {
    const order = STEPS.findIndex((item) => item.key === key);
    const current = STEPS.findIndex((item) => item.key === this.step());
    return order === current ? 'on' : order < current ? 'done' : 'todo';
  }

  pick(template: ProgramTemplateView): void {
    this.templateId.set(template.id);
  }

  setDates(dates: ProgramDates): void {
    this.dates.set(dates);
    this.setup.update((setup) => ({
      ...setup,
      midPayouts: setup.midPayouts.filter((payout) => payout.month < dates.months),
    }));
  }

  next(): void {
    if (this.step() === 'start') {
      const template = this.chosenTemplate();
      if (template) {
        this.setup.set(copySetup(template.setup));
        this.dates.set({
          startDate: template.startDate ?? '',
          months: template.months,
          customDates: template.monthDates?.length ? template.monthDates : null,
        });
        this.workshops.set([...template.workshops]);
        if (!this.programDescription()) this.programDescription.set(template.description ?? '');
      } else if (this.mode() === 'blank') {
        this.templateId.set(null);
      }
      this.step.set('setup');
    } else if (this.step() === 'setup') {
      this.showProblem.set(true);
      if (this.datesProblem()) return;
      this.showProblem.set(false);
      this.step.set('details');
    }
  }

  back(): void {
    this.step.set(this.step() === 'details' ? 'setup' : 'start');
  }

  create(): void {
    this.showProblem.set(true);
    if (this.problem()) return;
    const dates = this.dates();
    const start = dates.startDate;
    this.programs.addProgram({
      partnerId: this.partnerId(),
      name: this.programName().trim(),
      description: this.programDescription().trim(),
      startDate: start ? new Date(`${start}T00:00`) : null,
      months: dates.months,
      monthDates: dates.customDates ? programDatesFor(dates) : null,
      workshops: this.workshops(),
      setup: this.setup(),
      templateId: this.chosenTemplate()?.id ?? null,
      onCreated: (program) => {
        this.dialogRef.close();
        void this.router.navigate(['/partner-staff/programs', program.id, 'manage']);
      },
    });
  }
}
