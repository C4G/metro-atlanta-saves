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
  setup: { ...DEFAULT_PROGRAM_SETUP, midPayouts: [] },
  workshops: [],
  tasks: [],
  sessions: [],
});

export const fitToMonths = (draft: TemplateDraft, months: number): TemplateDraft => ({
  ...draft,
  months,
  setup: { ...draft.setup, midPayouts: draft.setup.midPayouts.filter((payout) => payout.month < months) },
  tasks: draft.tasks.filter((task) => task.month <= months),
  sessions: draft.sessions.filter((session) => session.month <= months),
});

@Component({
  selector: 'mas-template-editor-dialog',
  imports: [
    MatIcon,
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
            />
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
              <span id="template-editor-length" [class]="labelClass">Length</span>
              <div
                class="inline-flex items-center gap-1 self-start rounded-xl border border-brand/25 bg-surface-raised/70 p-1"
                role="group"
                aria-labelledby="template-editor-length"
              >
                <button
                  type="button"
                  class="flex h-8 w-8 items-center justify-center rounded-lg border border-brand/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40"
                  aria-label="Shorten the template"
                  [disabled]="draft().months <= 1"
                  (click)="setMonths(draft().months - 1)"
                >
                  <mat-icon class="mas-icon-sm" aria-hidden="true">remove</mat-icon>
                </button>
                <output class="min-w-20 text-center text-sm font-bold tabular-nums" aria-live="polite">
                  {{ draft().months }} {{ draft().months === 1 ? 'month' : 'months' }}
                </output>
                <button
                  type="button"
                  class="flex h-8 w-8 items-center justify-center rounded-lg border border-brand/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40"
                  aria-label="Lengthen the template"
                  [disabled]="draft().months >= 36"
                  (click)="setMonths(draft().months + 1)"
                >
                  <mat-icon class="mas-icon-sm" aria-hidden="true">add</mat-icon>
                </button>
              </div>
            </div>
            <div class="flex flex-col gap-1.5">
              <span id="template-editor-workshops" [class]="labelClass">Workshops</span>
              <mas-workshops-editor
                labelledBy="template-editor-workshops"
                [value]="draft().workshops"
                (valueChange)="patch({ workshops: $event })"
              />
            </div>
            <p class="text-xs text-ink-muted">
              Programs made from this template choose their own partner and start date.
            </p>
          }
          @case ('plan') {
            <mas-template-plan [months]="draft().months" [value]="plan()" (valueChange)="patch($event)" />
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

  readonly tab = signal<TemplateTab>(this.data.template ? 'setup' : 'details');
  readonly draft = signal<TemplateDraft>(this.data.template ? this.toDraft(this.data.template) : emptyTemplateDraft());
  readonly showProblem = signal(false);
  readonly plan = computed<TemplatePlan>(() => ({ tasks: this.draft().tasks, sessions: this.draft().sessions }));
  readonly problem = computed(() =>
    this.showProblem() && !this.draft().name.trim() ? 'Give the template a name on the Details tab.' : '',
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

  setMonths(months: number): void {
    this.draft.update((draft) => fitToMonths(draft, Math.min(36, Math.max(1, months))));
  }

  save(): void {
    this.showProblem.set(true);
    if (!this.draft().name.trim()) {
      this.tab.set('details');
      return;
    }
    this.templates.save({
      id: this.data.template?.id ?? null,
      draft: { ...this.draft(), name: this.draft().name.trim() },
      onSaved: () => this.dialogRef.close(),
    });
  }

  private toDraft(template: ProgramTemplateView): TemplateDraft {
    const { name, description, months, setup, workshops, tasks, sessions } = template;
    return {
      name,
      description,
      months,
      setup: copySetup(setup),
      workshops: [...workshops],
      tasks: tasks.map((task) => ({ ...task })),
      sessions: sessions.map((session) => ({ ...session })),
    };
  }
}
