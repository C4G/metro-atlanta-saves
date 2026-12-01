import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { CONTROL_SM, FIELD } from '../ui/staff-ui';

export const addWorkshop = (workshops: string[], name: string) => {
  const clean = name.trim().replace(/\s+/g, ' ');
  return clean && !workshops.some((workshop) => workshop.toLowerCase() === clean.toLowerCase())
    ? [...workshops, clean]
    : workshops;
};

@Component({
  selector: 'mas-workshops-editor',
  imports: [MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-2">
      @if (value().length) {
        <ul class="flex flex-wrap gap-1.5" [attr.aria-labelledby]="labelledBy()">
          @for (workshop of value(); track workshop) {
            <li
              class="inline-flex items-center gap-1 rounded-full border border-brand/30 bg-surface-raised/70 py-1 pl-3 pr-1 text-xs font-bold"
            >
              {{ workshop }}
              <button
                type="button"
                class="flex h-6 w-6 items-center justify-center rounded-full text-ink-subtle hover:bg-ink/5 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                [attr.aria-label]="'Remove ' + workshop"
                (click)="valueChange.emit(remove(workshop))"
              >
                <mat-icon class="!h-3.5 !w-3.5 !text-sm !leading-none" aria-hidden="true">close</mat-icon>
              </button>
            </li>
          }
        </ul>
      } @else {
        <p class="text-xs text-ink-muted">No workshops yet. Staff tick these off for each participant.</p>
      }
      <form class="flex gap-2" (submit)="$event.preventDefault(); add(entry)">
        <label class="min-w-0 flex-1">
          <span class="sr-only">New workshop name</span>
          <input
            #entry
            [class]="fieldClass"
            placeholder="Add a workshop, for example Budgeting"
            [value]="draft()"
            (input)="draft.set(entry.value)"
          />
        </label>
        <button type="submit" [class]="controlSmClass + ' !min-h-10'" [disabled]="!draft().trim()">
          <mat-icon class="mas-icon-sm" aria-hidden="true">add</mat-icon>
          Add
        </button>
      </form>
    </div>
  `,
  host: { class: 'block' },
})
export class WorkshopsEditorComponent {
  readonly value = input.required<string[]>();
  readonly labelledBy = input('');
  readonly valueChange = output<string[]>();
  readonly draft = signal('');
  readonly fieldClass = FIELD;
  readonly controlSmClass = CONTROL_SM;

  remove(workshop: string): string[] {
    return this.value().filter((item) => item !== workshop);
  }

  add(entry: HTMLInputElement): void {
    const next = addWorkshop(this.value(), this.draft());
    if (next !== this.value()) this.valueChange.emit(next);
    this.draft.set('');
    entry.value = '';
  }
}
