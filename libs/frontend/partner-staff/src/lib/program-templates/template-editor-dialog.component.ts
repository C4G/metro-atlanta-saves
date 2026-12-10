import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { SpinnerComponent } from '@mas/frontend-shared-components';
import { ProgramTemplatesStore, TemplateDraft } from '@mas/frontend-shared-data-access';
import {
  copySetup,
  DEFAULT_PROGRAM_MONTHS,
  DEFAULT_PROGRAM_SETUP,
  ProgramSetup,
  ProgramTemplateView,
} from '@mas/models';
import {
  ProgramDates,
  ProgramDatesEditorComponent,
  programDatesFor,
  programDatesProblem,
} from '../program/setup/program-dates-editor.component';
import { SetupEditorComponent } from '../program/setup/setup-editor.component';
import { WorkshopsEditorComponent } from '../program/setup/workshops-editor.component';
import { CONTROL, CONTROL_SOLID, FIELD, LABEL } from '../program/ui/staff-ui';
import { WindowFrameComponent } from '../program/ui/window-frame.component';
import { TemplatePlan, TemplatePlanComponent } from './template-plan.component';

export type TemplateEditorData = { template: ProgramTemplateView | null };
type TemplateTab = 'setup' | 'details' | 'plan';

export const emptyTemplateDraft = (): TemplateDraft => ({
  name: '',
  description: null,
  months: DEFAULT_PROGRAM_MONTHS,
  startDate: null,
  monthDates: null,
  setup: { ...DEFAULT_PROGRAM_SETUP, midPayouts: [] },
  workshops: [],
  tasks: [],
  sessions: [],
});

export const fitToMonths = (draft: TemplateDraft, months: number): TemplateDraft => ({
  ...draft,
  months,
  monthDates: draft.monthDates ? draft.monthDates.slice(0, months) : null,
  setup: { ...draft.setup, midPayouts: draft.setup.midPayouts.filter((payout) => payout.month < months) },
  tasks: draft.tasks.filter((task) => task.month <= months),
  sessions: draft.sessions.filter((session) => session.month <= months),
});

@Component({
  selector: 'mas-template-editor-dialog',
  imports: [
    MatIcon,
    ProgramDatesEditorComponent,
    SetupEditorComponent,
    SpinnerComponent,
    TemplatePlanComponent,
    WindowFrameComponent,
    WorkshopsEditorComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mas-window-frame
      [heading]="data.template ? draft().name || 'Template' : 'New template'"
      headingId="template-editor-heading"
      [subtitle]="subtitle()"
      [busy]="templates.saving()"
    >
      <span
        windowLead
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft/80 text-brand-strong"
        aria-hidden="true"
      >
        <mat-icon>layers</mat-icon>
      </span>
      <div
        windowActions
        class="inline-flex gap-1 rounded-xl border border-brand/25 bg-surface-raised/70 p-1 max-sm:order-last max-sm:w-full"
        role="tablist"
        aria-label="Template sections"
      >
        @for (item of tabs; track item.key) {
          <button
            type="button"
            role="tab"
            class="flex min-h-8 items-center justify-center rounded-lg border border-transparent px-3 text-xs font-bold text-ink-muted transition-colors hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand aria-selected:border-brand/70 aria-selected:bg-surface-raised aria-selected:text-brand-strong max-sm:flex-1"
            [attr.aria-selected]="tab() === item.key"
            (click)="tab.set(item.key)"
          >
            {{ item.label }}
          </button>
        }
      </div>

      <div class="flex flex-col gap-3.5 p-4 sm:p-5" role="tabpanel">
        @switch (tab()) {
          @case ('setup') {
            <mas-setup-editor
              [value]="draft().setup"
              [months]="draft().months"
              (valueChange)="patch({ setup: $event })"
            >
              <mas-program-dates-editor
                setupDates
                idPrefix="template-editor"
                noun="template"
                [optionalStart]="true"
                [value]="dates()"
                (valueChange)="setDates($event)"
              />
            </mas-setup-editor>
          }
          @case ('details') {
            <div class="flex flex-col gap-1.5">
              <label for="template-editor-name" [class]="labelClass">Template name</label>
              <input
                #name
                id="template-editor-name"
                [class]="fieldClass"
                [value]="draft().name"
                placeholder="For example Financial Achievement Club 2027"
                (input)="patch({ name: name.value })"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="template-editor-description" [class]="labelClass">
                Description
                <span class="font-normal">(optional)</span>
              </label>
              <input
                #description
                id="template-editor-description"
                [class]="fieldClass"
                [value]="draft().description ?? ''"
                (input)="patch({ description: description.value || null })"
              />
            </div>
            <div class="flex flex-col gap-1.5">
              <span id="template-editor-workshops" [class]="labelClass">Workshops</span>
              <mas-workshops-editor
                labelledBy="template-editor-workshops"
                [value]="draft().workshops"
                (valueChange)="patch({ workshops: $event })"
              />
            </div>
            <p class="text-xs text-ink-muted">Programs made from this template choose their own partner.</p>
          }
          @case ('plan') {
            <mas-template-plan
              [months]="draft().months"
              [dates]="monthDates()"
              [value]="plan()"
              (valueChange)="patch($event)"
            />
          }
        }
        @if (problem() || templates.error()) {
          <p role="alert" class="text-xs font-bold text-danger">{{ problem() || templates.error() }}</p>
        }
      </div>

      <button windowFooter type="button" [class]="controlClass" (click)="dialogRef.close()">Cancel</button>
      <button windowFooter type="button" [class]="solidClass" [disabled]="templates.saving()" (click)="save()">
        @if (templates.saving()) {
          <mas-spinner />
        }
        Save template
      </button>
    </mas-window-frame>
  `,
})
export class TemplateEditorDialogComponent {
  readonly dialogRef = inject(MatDialogRef<TemplateEditorDialogComponent>);
  readonly data = inject<TemplateEditorData>(MAT_DIALOG_DATA);
  readonly templates = inject(ProgramTemplatesStore);
  readonly labelClass = LABEL;
  readonly fieldClass = FIELD;
  readonly controlClass = CONTROL;
  readonly solidClass = CONTROL_SOLID;
  readonly tabs: { key: TemplateTab; label: string }[] = [
    { key: 'setup', label: 'Setup' },
    { key: 'details', label: 'Details' },
    { key: 'plan', label: 'Monthly plan' },
  ];

  readonly tab = signal<TemplateTab>('setup');
  readonly draft = signal<TemplateDraft>(this.data.template ? this.toDraft(this.data.template) : emptyTemplateDraft());
  readonly showProblem = signal(false);
  readonly plan = computed<TemplatePlan>(() => ({ tasks: this.draft().tasks, sessions: this.draft().sessions }));
  readonly dates = computed<ProgramDates>(() => ({
    startDate: this.draft().startDate ?? '',
    months: this.draft().months,
    customDates: this.draft().monthDates,
  }));
  readonly datesProblem = computed(() => programDatesProblem(this.dates()));
  readonly monthDates = computed(() => (this.datesProblem() ? [] : programDatesFor(this.dates())));
  readonly problem = computed(() =>
    !this.showProblem()
      ? ''
      : !this.draft().name.trim()
        ? 'Give the template a name on the Details tab.'
        : (this.datesProblem() ?? ''),
  );
  readonly subtitle = computed(() => {
    const template = this.data.template;
    if (!template) return 'Only admins can see and use templates';
    return `Template · ${template.usedBy ? `used by ${template.usedBy} ${template.usedBy === 1 ? 'program' : 'programs'} · changes don’t affect them` : 'not used yet'}`;
  });

  constructor() {
    this.templates.clearError();
  }

  patch(changes: Partial<TemplateDraft> | { setup: ProgramSetup }): void {
    this.draft.update((draft) => ({ ...draft, ...changes }));
  }

  setDates({ startDate, months, customDates }: ProgramDates): void {
    this.draft.update((draft) =>
      fitToMonths({ ...draft, startDate: startDate || null, monthDates: customDates }, months),
    );
  }

  save(): void {
    this.showProblem.set(true);
    if (!this.draft().name.trim()) {
      this.tab.set('details');
      return;
    }
    if (this.datesProblem()) {
      this.tab.set('setup');
      return;
    }
    const draft = this.draft();
    this.templates.save({
      id: this.data.template?.id ?? null,
      draft: {
        ...draft,
        name: draft.name.trim(),
        monthDates: draft.monthDates ? programDatesFor(this.dates()) : null,
      },
      onSaved: () => this.dialogRef.close(),
    });
  }

  private toDraft(template: ProgramTemplateView): TemplateDraft {
    const { name, description, months, startDate, monthDates, setup, workshops, tasks, sessions } = template;
    return {
      name,
      description,
      months,
      startDate,
      monthDates: monthDates ? monthDates.map((month) => ({ ...month })) : null,
      setup: copySetup(setup),
      workshops: [...workshops],
      tasks: tasks.map((task) => ({ ...task })),
      sessions: sessions.map((session) => ({ ...session })),
    };
  }
}
