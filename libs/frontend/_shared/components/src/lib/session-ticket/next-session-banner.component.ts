import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { ProgramSessionView } from '@mas/models';
import { sessionTicketView } from './session-ticket.component';

const DAY_MS = 24 * 60 * 60 * 1000;

export const daysUntil = (startsAt: string, now: Date) => {
  const start = new Date(startsAt);
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const to = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
  return Math.max(0, Math.round((to - from) / DAY_MS));
};

@Component({
  selector: 'mas-next-session-banner',
  imports: [MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let view = ticket();
    @let days = countdown();
    <section
      class="grid items-center gap-4 rounded-2xl border border-review/40 bg-gradient-to-r from-review-soft to-surface-raised p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:p-5"
      aria-labelledby="next-session-heading"
    >
      <div
        class="flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 border-review/50 bg-surface-raised text-review-ink sm:h-20 sm:w-20"
        aria-hidden="true"
      >
        @if (days === 0) {
          <span class="font-serif text-lg font-semibold">Today</span>
        } @else {
          <span class="font-serif text-2xl font-semibold leading-7 tabular-nums sm:text-3xl">{{ days }}</span>
          <span class="text-[0.6875rem] font-bold">{{ days === 1 ? 'day' : 'days' }}</span>
        }
      </div>
      <div class="min-w-0">
        <p class="text-xs font-bold text-review-ink">
          {{ days === 0 ? 'Your session is today' : 'Next session' }}{{ programName() ? ' · ' + programName() : '' }}
          @if (days > 0) {
            <span class="sr-only">, in {{ days }} {{ days === 1 ? 'day' : 'days' }}</span>
          }
        </p>
        <h2 id="next-session-heading" class="mt-0.5 text-lg font-bold leading-6">{{ session().name }}</h2>
        <p class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
          <span class="inline-flex items-center gap-1 tabular-nums">
            <mat-icon class="!h-3.5 !w-3.5 !text-sm !leading-none text-review-ink" aria-hidden="true">event</mat-icon>
            {{ view.month }} {{ view.day }} · {{ view.when }}
          </span>
          @if (view.place) {
            <span class="inline-flex items-center gap-1">
              <mat-icon class="!h-3.5 !w-3.5 !text-sm !leading-none text-review-ink" aria-hidden="true">
                location_on
              </mat-icon>
              {{ view.place }}
            </span>
          }
        </p>
      </div>
      @if (view.link) {
        <a
          [href]="view.link"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-4 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          [class]="
            days === 0
              ? 'border-brand-strong bg-brand-strong text-brand-on hover:bg-brand'
              : 'border-brand/70 bg-surface-raised text-brand-strong hover:border-brand'
          "
          [attr.aria-label]="view.joinLabel + ': ' + session().name + ' (opens in a new tab)'"
        >
          <mat-icon class="mas-icon-sm" aria-hidden="true">videocam</mat-icon>
          {{ view.joinLabel }}
        </a>
      } @else {
        <span
          class="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-dashed border-ink-muted/55 px-4 text-xs font-bold text-ink-muted"
        >
          <mat-icon class="mas-icon-sm" aria-hidden="true">location_on</mat-icon>
          In-person only
        </span>
      }
    </section>
  `,
  host: { class: 'block' },
})
export class NextSessionBannerComponent {
  readonly session = input.required<ProgramSessionView>();
  readonly programName = input('');
  readonly now = input<Date>(new Date());
  readonly ticket = computed(() => sessionTicketView(this.session(), this.now()));
  readonly countdown = computed(() => daysUntil(this.session().startsAt, this.now()));
}
