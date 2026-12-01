import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

const TIME_STEP_MINUTES = 15;

const minutesOf = (value: string) => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

const pad = (part: number) => String(part).padStart(2, '0');

export const timeValue = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

export const timeLabel = (value: string) => {
  const minutes = minutesOf(value);
  if (minutes === null) return value;
  const hours = Math.floor(minutes / 60);
  return `${hours % 12 || 12}:${pad(minutes % 60)} ${hours < 12 ? 'AM' : 'PM'}`;
};

export const durationLabel = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours} hr` : '', rest ? `${rest} min` : ''].filter(Boolean).join(' ');
};

export const timeOptions = (value: string, after: string | null) => {
  const start = after ? minutesOf(after) : null;
  const values = Array.from({ length: (24 * 60) / TIME_STEP_MINUTES }, (_, index) =>
    timeValue(index * TIME_STEP_MINUTES),
  );
  if (minutesOf(value) !== null && !values.includes(value)) values.push(value);
  return values
    .sort((a, b) => (minutesOf(a) ?? 0) - (minutesOf(b) ?? 0))
    .map((option) => {
      const minutes = minutesOf(option) ?? 0;
      const length = start !== null && minutes > start ? durationLabel(minutes - start) : '';
      return { value: option, label: length ? `${timeLabel(option)} (${length})` : timeLabel(option) };
    });
};

@Component({
  selector: 'mas-time-select',
  imports: [MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      [class]="tall() ? 'min-h-11' : 'min-h-10'"
      class="relative flex w-full items-center gap-2 rounded-xl border border-brand/25 bg-surface-raised/70 pl-3 pr-9 text-sm text-ink transition-colors focus-within:border-brand/70 focus-within:bg-surface-raised focus-within:ring-2 focus-within:ring-brand hover:border-brand/70"
    >
      <mat-icon class="mas-icon-sm shrink-0 text-ink-muted" aria-hidden="true">schedule</mat-icon>
      <span class="shrink-0 tabular-nums" aria-hidden="true">{{ shown() }}</span>
      <select
        [id]="inputId()"
        class="absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-xl opacity-0"
        [value]="value()"
        (change)="pick($event)"
      >
        @for (option of options(); track option.value) {
          <option [value]="option.value" [selected]="option.value === value()">{{ option.label }}</option>
        }
      </select>
      <mat-icon class="mas-icon-sm pointer-events-none absolute right-3 text-ink-muted" aria-hidden="true">
        expand_more
      </mat-icon>
    </div>
  `,
  host: { class: 'block' },
})
export class TimeSelectComponent {
  readonly inputId = input.required<string>();
  readonly value = input.required<string>();
  readonly after = input<string | null>(null);
  readonly tall = input(false);
  readonly valueChange = output<string>();
  readonly options = computed(() => timeOptions(this.value(), this.after()));
  readonly shown = computed(() => timeLabel(this.value()));

  pick(event: Event): void {
    if (event.target instanceof HTMLSelectElement) this.valueChange.emit(event.target.value);
  }
}
