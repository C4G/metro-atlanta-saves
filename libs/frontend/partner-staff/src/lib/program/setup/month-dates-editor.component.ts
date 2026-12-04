import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, LOCALE_ID, output, signal } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { DateInputComponent } from '@mas/frontend-shared-components';
import { daysBetween, MonthDates } from '@mas/models';
import { CONTROL_SM, LABEL, ROW } from '../ui/staff-ui';

export const shortDate = (iso: string, locale: string) => formatDate(`${iso}T12:00`, 'MMM d, y', locale);

const dayCount = (days: number) => `${days} ${days === 1 ? 'day' : 'days'}`;

export const monthDateRows = (dates: MonthDates[], locale: string) =>
  dates.map((month, index) => {
    const gap = index ? daysBetween(dates[index - 1].end, month.start) - 1 : 0;
    return {
      n: index + 1,
      ...month,
      startLabel: shortDate(month.start, locale),
      lengthLabel: dayCount(daysBetween(month.start, month.end) + 1),
      breakLabel: gap > 0 ? `Break of ${dayCount(gap)}` : '',
    };
  });

export const monthDatesSummary = (dates: MonthDates[], custom: boolean) => {
  if (!dates.length) return 'Add a start date to see each month’s dates.';
  const breaks = dates.filter((month, index) => index && daysBetween(dates[index - 1].end, month.start) > 1).length;
  if (!custom) return 'Automatic. Each month starts on the same day of the month as the start date.';
  return `Custom dates${breaks ? `, with ${breaks} ${breaks === 1 ? 'break' : 'breaks'}` : ''}.`;
};

@Component({
  selector: 'mas-month-dates-editor',
  imports: [DateInputComponent, MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col gap-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex min-w-0 flex-col gap-0.5">
          <span id="month-dates-label" [class]="labelClass">Month dates</span>
          <span class="text-xs text-ink-muted">{{ summary() }}</span>
        </div>
        @if (dates().length) {
          <div class="flex flex-wrap gap-2">
            @if (custom()) {
              <button type="button" [class]="controlClass" (click)="valueChange.emit(null)">
                <mat-icon class="mas-icon-sm" aria-hidden="true">restart_alt</mat-icon>
                Use automatic dates
              </button>
            }
            <button
              type="button"
              [class]="controlClass"
              aria-controls="month-dates-list"
              [attr.aria-expanded]="expanded()"
              [disabled]="!!problem()"
              (click)="open.set(!open())"
            >
              <mat-icon class="mas-icon-sm" aria-hidden="true">
                {{ expanded() ? 'expand_less' : 'edit_calendar' }}
              </mat-icon>
              {{ expanded() ? 'Hide month dates' : 'Edit month dates' }}
            </button>
          </div>
        }
      </div>
      @if (expanded() && dates().length) {
        <ol id="month-dates-list" aria-labelledby="month-dates-label" class="flex flex-col gap-1.5">
          @for (row of rows(); track row.n) {
            @if (row.breakLabel) {
              <li class="flex items-center gap-2 px-3 text-xs font-bold text-ink-muted">
                <mat-icon class="mas-icon-sm" aria-hidden="true">pause_circle</mat-icon>
                {{ row.breakLabel }}
              </li>
            }
            <li [class]="rowClass + ' grid items-center gap-2 p-2 sm:grid-cols-[4.5rem_1fr_1fr_4.5rem]'">
              <span class="flex items-baseline justify-between gap-2 px-1 sm:contents">
                <span class="text-sm font-bold">Month {{ row.n }}</span>
                <span class="text-xs tabular-nums text-ink-muted sm:hidden">{{ row.lengthLabel }}</span>
              </span>
              <span class="grid grid-cols-2 gap-2 sm:contents">
                @if (row.n === 1) {
                  <span
                    class="flex min-h-11 items-center gap-2 rounded-xl border border-outline/60 px-3 text-sm text-ink-muted"
                    [attr.aria-label]="'Month 1 starts ' + row.startLabel + ', the program start date'"
                  >
                    <mat-icon class="mas-icon-sm shrink-0" aria-hidden="true">lock</mat-icon>
                    {{ row.startLabel }}
                  </span>
                } @else {
                  <mas-date-input
                    [inputId]="'month-' + row.n + '-start'"
                    [ariaLabel]="'Month ' + row.n + ' starts'"
                    [clearable]="false"
                    [value]="row.start"
                    (valueChange)="change(row.n, 'start', $event)"
                  />
                }
                <mas-date-input
                  [inputId]="'month-' + row.n + '-end'"
                  [ariaLabel]="'Month ' + row.n + ' ends'"
                  [clearable]="false"
                  [min]="row.start"
                  [value]="row.end"
                  (valueChange)="change(row.n, 'end', $event)"
                />
              </span>
              <span class="hidden text-right text-xs tabular-nums text-ink-muted sm:block">{{ row.lengthLabel }}</span>
            </li>
          }
        </ol>
        @if (problem()) {
          <p class="flex items-start gap-2 text-xs font-bold text-warn-ink" role="alert">
            <mat-icon class="mas-icon-sm shrink-0" aria-hidden="true">warning</mat-icon>
            {{ problem() }}
          </p>
        }
        <p class="text-xs text-ink-muted">
          Month 1 starts on the start date. Tasks and sessions move with their month and keep their place in it.
        </p>
      }
    </div>
  `,
  host: { class: 'block' },
})
export class MonthDatesEditorComponent {
  readonly dates = input.required<MonthDates[]>();
  readonly custom = input(false);
  readonly problem = input<string | null>(null);
  readonly valueChange = output<MonthDates[] | null>();
  readonly open = signal(false);
  readonly expanded = computed(() => this.open() || !!this.problem());
  private readonly locale = inject(LOCALE_ID);
  readonly rows = computed(() => monthDateRows(this.dates(), this.locale));
  readonly summary = computed(() => monthDatesSummary(this.dates(), this.custom()));
  readonly labelClass = LABEL;
  readonly controlClass = CONTROL_SM;
  readonly rowClass = ROW;

  change(month: number, edge: keyof MonthDates, value: string): void {
    if (!value) return;
    this.valueChange.emit(
      this.dates().map((dates, index) => (index === month - 1 ? { ...dates, [edge]: value } : dates)),
    );
  }
}
