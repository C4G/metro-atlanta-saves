import { ChangeDetectionStrategy, Component, computed, inject, input, LOCALE_ID, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { DateInputComponent } from '@mas/frontend-shared-components';
import { daysBetween, MonthDates, monthDatesFor, monthDatesProblem, shiftMonthDates } from '@mas/models';
import { FieldHelpComponent } from '../ui/field-help.component';
import { LABEL } from '../ui/staff-ui';
import { MonthDatesEditorComponent, shortDate } from './month-dates-editor.component';
import { SETUP_ICON, SETUP_ROW, SETUP_TITLE } from './setup-editor.component';

export type ProgramDates = { startDate: string; months: number; customDates: MonthDates[] | null };

export const MAX_MONTHS = 36;

export const programDatesFor = ({ startDate, months, customDates }: ProgramDates) =>
  monthDatesFor(startDate || null, months, customDates);

export const programDatesProblem = (dates: ProgramDates) =>
  dates.customDates ? monthDatesProblem(programDatesFor(dates)) : null;

export const withStartDate = (dates: ProgramDates, startDate: string): ProgramDates => ({
  ...dates,
  startDate,
  customDates:
    dates.customDates && dates.startDate && startDate
      ? shiftMonthDates(dates.customDates, daysBetween(dates.startDate, startDate))
      : startDate
        ? dates.customDates
        : null,
});

@Component({
  selector: 'mas-program-dates-editor',
  imports: [DateInputComponent, FieldHelpComponent, MatIcon, MonthDatesEditorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div [class]="rowClass">
      <div>
        <p [class]="titleClass">
          <mat-icon [class]="iconClass" aria-hidden="true">calendar_month</mat-icon>
          Start date and length
          <mas-field-help label="Start date and length" [text]="hint()" />
        </p>
      </div>
      <div class="flex min-w-0 flex-col gap-3">
        <div class="grid gap-3 sm:grid-cols-2">
          <div class="flex flex-col gap-1.5">
            <label [for]="idPrefix() + '-start'" [class]="labelClass">
              Start date
              @if (optionalStart()) {
                <span class="font-normal">(optional)</span>
              }
            </label>
            <mas-date-input
              [inputId]="idPrefix() + '-start'"
              [value]="value().startDate"
              (valueChange)="valueChange.emit(withStart(value(), $event))"
            />
          </div>
          <div class="flex flex-col gap-1.5">
            <span [id]="idPrefix() + '-length'" [class]="labelClass">Length</span>
            <div class="flex flex-wrap items-center gap-2.5">
              <div
                class="inline-flex items-center gap-1 rounded-xl border border-brand/25 bg-surface-raised/70 p-1"
                role="group"
                [attr.aria-labelledby]="idPrefix() + '-length'"
              >
                <button
                  type="button"
                  class="flex h-8 w-8 items-center justify-center rounded-lg border border-brand/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40"
                  [attr.aria-label]="'Shorten the ' + noun()"
                  [disabled]="value().months <= 1"
                  (click)="setMonths(value().months - 1)"
                >
                  <mat-icon class="mas-icon-sm" aria-hidden="true">remove</mat-icon>
                </button>
                <output class="min-w-20 text-center text-sm font-bold tabular-nums" aria-live="polite">
                  {{ value().months }} {{ value().months === 1 ? 'month' : 'months' }}
                </output>
                <button
                  type="button"
                  class="flex h-8 w-8 items-center justify-center rounded-lg border border-brand/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40"
                  [attr.aria-label]="'Lengthen the ' + noun()"
                  [disabled]="value().months >= maxMonths"
                  (click)="setMonths(value().months + 1)"
                >
                  <mat-icon class="mas-icon-sm" aria-hidden="true">add</mat-icon>
                </button>
              </div>
              <span class="text-xs text-ink-muted">{{ endLabel() }}</span>
            </div>
          </div>
        </div>
        <mas-month-dates-editor
          [dates]="dates()"
          [custom]="!!value().customDates"
          [problem]="problem()"
          (valueChange)="setCustom($event)"
        />
      </div>
    </div>
  `,
  host: { class: 'block' },
})
export class ProgramDatesEditorComponent {
  readonly value = input.required<ProgramDates>();
  readonly idPrefix = input('program-dates');
  readonly noun = input<'program' | 'template'>('program');
  readonly optionalStart = input(false);
  readonly valueChange = output<ProgramDates>();
  private readonly locale = inject(LOCALE_ID);
  readonly withStart = withStartDate;
  readonly maxMonths = MAX_MONTHS;
  readonly rowClass = SETUP_ROW.replace(' first:border-t-0', '');
  readonly titleClass = SETUP_TITLE;
  readonly iconClass = SETUP_ICON;
  readonly labelClass = LABEL;

  readonly dates = computed(() => programDatesFor(this.value()));
  readonly problem = computed(() => programDatesProblem(this.value()));
  readonly endLabel = computed(() => {
    const last = this.dates().at(-1);
    return last ? `Ends ${shortDate(last.end, this.locale)}` : '';
  });
  readonly hint = computed(() =>
    this.noun() === 'template'
      ? 'Programs made from this template start with these dates. Staff can change them.'
      : 'Month 1 starts on the start date. Payouts can only fall inside these months.',
  );

  setCustom(customDates: MonthDates[] | null): void {
    this.valueChange.emit({ ...this.value(), customDates });
  }

  setMonths(value: number): void {
    const months = Math.min(MAX_MONTHS, Math.max(1, value));
    const custom = this.value().customDates;
    this.valueChange.emit({ ...this.value(), months, customDates: custom ? custom.slice(0, months) : null });
  }
}
