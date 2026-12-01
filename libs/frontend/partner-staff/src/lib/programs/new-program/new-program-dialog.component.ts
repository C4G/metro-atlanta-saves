import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, LOCALE_ID, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { Router } from '@angular/router';
import { DateInputComponent, SpinnerComponent } from '@mas/frontend-shared-components';
import { PartnersStore, ProgramsStore, ProgramTemplatesStore } from '@mas/frontend-shared-data-access';
import {
  copySetup,
  DEFAULT_PROGRAM_MONTHS,
  DEFAULT_PROGRAM_SETUP,
  payoutCountLabel,
  ProgramSetup,
  ProgramTemplateView,
} from '@mas/models';
import { SetupEditorComponent } from '../../program/setup/setup-editor.component';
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
    DateInputComponent,
    MatIcon,
    SetupEditorComponent,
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
                  <p class="max-w-md text-sm text-ink-muted">
                    Templates are saved from a program’s Setup tab, or created in Admin settings → Program templates.
                    Start blank for now, then save this program as a template when it’s ready.
                  </p>
                  <button type="button" [class]="solidClass + ' mt-1'" (click)="mode.set('blank')">
                    Start blank instead
                  </button>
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
                  . Changes here apply to this program only.
                </span>
              </p>
            }
            <mas-setup-editor [value]="setup()" [months]="months()" (valueChange)="setup.set($event)" />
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
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="flex flex-col gap-1.5">
                <label for="new-program-start" [class]="labelClass">Start date</label>
                <mas-date-input
                  inputId="new-program-start"
                  [value]="startDate()"
                  (valueChange)="startDate.set($event)"
                />
              </div>
              <div class="flex flex-col gap-1.5">
                <span id="new-program-length" [class]="labelClass">Length</span>
                <div class="flex flex-wrap items-center gap-2.5">
                  <div
                    class="inline-flex items-center gap-1 rounded-xl border border-brand/25 bg-surface-raised/70 p-1"
                    role="group"
                    aria-labelledby="new-program-length"
                  >
                    <button
                      type="button"
                      class="flex h-8 w-8 items-center justify-center rounded-lg border border-brand/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40"
                      aria-label="Shorten the program"
                      [disabled]="months() <= 1"
                      (click)="setMonths(months() - 1)"
                    >
                      <mat-icon class="mas-icon-sm" aria-hidden="true">remove</mat-icon>
                    </button>
                    <output class="min-w-20 text-center text-sm font-bold tabular-nums" aria-live="polite">
                      {{ months() }} {{ months() === 1 ? 'month' : 'months' }}
                    </output>
                    <button
                      type="button"
                      class="flex h-8 w-8 items-center justify-center rounded-lg border border-brand/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40"
                      aria-label="Lengthen the program"
                      [disabled]="months() >= 36"
                      (click)="setMonths(months() + 1)"
                    >
                      <mat-icon class="mas-icon-sm" aria-hidden="true">add</mat-icon>
                    </button>
                  </div>
                  <span class="text-xs text-ink-muted">{{ endLabel() }}</span>
                </div>
              </div>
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
  private readonly router = inject(Router);
  private readonly locale = inject(LOCALE_ID);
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
  readonly mode = signal<'blank' | 'template'>('blank');
  readonly templateId = signal<string | null>(null);
  readonly setup = signal<ProgramSetup>({ ...DEFAULT_PROGRAM_SETUP });
  readonly months = signal(DEFAULT_PROGRAM_MONTHS);
  readonly workshops = signal<string[]>([]);
  readonly programName = signal('');
  readonly programDescription = signal('');
  readonly partnerId = signal('');
  readonly startDate = signal('');
  readonly showProblem = signal(false);

  readonly chosenTemplate = computed(() =>
    this.mode() === 'template' ? (this.templates.templates().find(({ id }) => id === this.templateId()) ?? null) : null,
  );
  readonly canContinue = computed(() => this.step() !== 'start' || this.mode() === 'blank' || !!this.chosenTemplate());
  readonly endLabel = computed(() => programEndLabel(this.startDate(), this.months(), this.locale));
  readonly problem = computed(() =>
    !this.programName().trim()
      ? 'Give the program a name.'
      : !this.partnerId()
        ? 'Choose the partner who runs it.'
        : '',
  );

  constructor() {
    this.templates.load();
    if (!this.partners.partners().length) this.partners.getPartners();
  }

  stepState(key: NewProgramStep): 'on' | 'done' | 'todo' {
    const order = STEPS.findIndex((item) => item.key === key);
    const current = STEPS.findIndex((item) => item.key === this.step());
    return order === current ? 'on' : order < current ? 'done' : 'todo';
  }

  pick(template: ProgramTemplateView): void {
    this.templateId.set(template.id);
  }

  setMonths(value: number): void {
    const months = Math.min(36, Math.max(1, value));
    this.months.set(months);
    this.setup.update((setup) => ({
      ...setup,
      midPayouts: setup.midPayouts.filter((payout) => payout.month < months),
    }));
  }

  next(): void {
    if (this.step() === 'start') {
      const template = this.chosenTemplate();
      if (template) {
        this.setup.set(copySetup(template.setup));
        this.months.set(template.months);
        this.workshops.set([...template.workshops]);
        if (!this.programDescription()) this.programDescription.set(template.description ?? '');
      } else if (this.mode() === 'blank') {
        this.templateId.set(null);
      }
      this.step.set('setup');
    } else if (this.step() === 'setup') {
      this.step.set('details');
    }
  }

  back(): void {
    this.step.set(this.step() === 'details' ? 'setup' : 'start');
  }

  create(): void {
    this.showProblem.set(true);
    if (this.problem()) return;
    const start = this.startDate();
    this.programs.addProgram({
      partnerId: this.partnerId(),
      name: this.programName().trim(),
      description: this.programDescription().trim(),
      startDate: start ? new Date(`${start}T00:00`) : null,
      months: this.months(),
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
