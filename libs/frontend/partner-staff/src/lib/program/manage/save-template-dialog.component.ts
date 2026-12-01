import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { SpinnerComponent } from '@mas/frontend-shared-components';
import {
  ProgramSessionsStore,
  ProgramsStore,
  ProgramTemplatesStore,
  TaskReviewStore,
} from '@mas/frontend-shared-data-access';
import { CONTROL, CONTROL_SOLID, FIELD, LABEL } from '../ui/staff-ui';
import { WindowFrameComponent } from '../ui/window-frame.component';

const templateIncludes = (counts: { months: number; workshops: number; tasks: number; sessions: number }) => [
  'Setup',
  `Length: ${counts.months} ${counts.months === 1 ? 'month' : 'months'}`,
  `${counts.workshops} ${counts.workshops === 1 ? 'workshop' : 'workshops'}`,
  `${counts.tasks} ${counts.tasks === 1 ? 'task' : 'tasks'}`,
  `${counts.sessions} ${counts.sessions === 1 ? 'session' : 'sessions'}`,
];

@Component({
  selector: 'mas-save-template-dialog',
  imports: [SpinnerComponent, WindowFrameComponent],
  providers: [ProgramTemplatesStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mas-window-frame heading="Save as template" headingId="save-template-heading" [busy]="templates.saving()">
      <form class="flex flex-col gap-3.5 p-4 sm:p-5" (submit)="$event.preventDefault(); save()">
        <div class="flex flex-col gap-1.5">
          <label for="template-name" [class]="labelClass">Template name</label>
          <input
            #name
            id="template-name"
            [class]="fieldClass"
            [value]="templateName()"
            (input)="templateName.set(name.value)"
          />
        </div>
        <div class="flex flex-col gap-1.5">
          <label for="template-description" [class]="labelClass">
            Description
            <span class="font-normal">(optional)</span>
          </label>
          <input
            #description
            id="template-description"
            [class]="fieldClass"
            placeholder="For example 6 months, $100 a month, credit bonus"
            [value]="templateDescription()"
            (input)="templateDescription.set(description.value)"
          />
        </div>
        <div class="flex flex-col gap-1.5">
          <span [class]="labelClass">This template includes</span>
          <ul class="flex flex-wrap gap-1.5">
            @for (item of includes(); track item) {
              <li class="rounded-lg bg-brand-soft/50 px-2 py-0.5 text-xs font-bold text-brand-strong">{{ item }}</li>
            }
          </ul>
          <p class="text-xs text-ink-muted">
            The program’s name, partner, start date, participants and materials are not saved. Task and session dates
            become days of the month.
          </p>
        </div>
        @if (templates.error()) {
          <p role="alert" class="text-xs font-bold text-danger">{{ templates.error() }}</p>
        }
      </form>
      <button windowFooter type="button" [class]="controlClass" (click)="dialogRef.close()">Cancel</button>
      <button
        windowFooter
        type="button"
        [class]="solidClass"
        [disabled]="!templateName().trim() || templates.saving()"
        (click)="save()"
      >
        @if (templates.saving()) {
          <mas-spinner />
        }
        Save template
      </button>
    </mas-window-frame>
  `,
})
export class SaveTemplateDialogComponent {
  readonly dialogRef = inject(MatDialogRef<SaveTemplateDialogComponent>);
  readonly templates = inject(ProgramTemplatesStore);
  private readonly programs = inject(ProgramsStore);
  private readonly review = inject(TaskReviewStore);
  private readonly sessions = inject(ProgramSessionsStore);
  readonly labelClass = LABEL;
  readonly fieldClass = FIELD;
  readonly controlClass = CONTROL;
  readonly solidClass = CONTROL_SOLID;
  readonly templateName = signal(this.programs.program()?.name ?? '');
  readonly templateDescription = signal('');
  readonly includes = computed(() =>
    templateIncludes({
      months: Math.max(this.review.months().length, 1),
      workshops: this.programs.program()?.workshops.length ?? 0,
      tasks: (this.review.data()?.requirements ?? []).filter(({ month }) => month !== null).length,
      sessions: this.sessions.sessions().length,
    }),
  );

  save(): void {
    const program = this.programs.program();
    if (!program || !this.templateName().trim()) return;
    this.templates.saveFromProgram({
      programId: program.id,
      name: this.templateName().trim(),
      description: this.templateDescription().trim() || null,
      onSaved: () => this.dialogRef.close(),
    });
  }
}
