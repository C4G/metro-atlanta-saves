import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { ProgramSessionView, sessionDateParts, sessionTimeLabel } from '@mas/models';

export type SessionTicketLayout = 'inline' | 'stack';

const SAME_DAY = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export const sessionTicketView = (session: ProgramSessionView, now: Date) => {
  const { weekday, month, day } = sessionDateParts(session.startsAt, session.timeZone);
  const ended = new Date(session.endsAt) <= now;
  const today = !ended && SAME_DAY(new Date(session.startsAt), now);
  return {
    month,
    day,
    when: `${weekday} · ${sessionTimeLabel(session.startsAt, session.endsAt, session.timeZone)}`,
    place: session.place,
    link: session.link,
    ended,
    today,
    joinLabel: today ? 'Join now' : 'Join online',
  };
};

const JOIN =
  'inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand';

@Component({
  selector: 'mas-session-ticket',
  imports: [MatIcon, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let view = ticket();
    <article
      class="grid grid-cols-[3.5rem_minmax(0,1fr)] rounded-xl border border-review/35 bg-surface-raised/70 transition-colors hover:border-review/70 hover:bg-surface-raised"
      [class.opacity-60]="view.ended"
      [attr.aria-label]="session().name + ', ' + view.month + ' ' + view.day + ', ' + view.when"
    >
      <div
        class="flex flex-col items-center justify-center border-r-[1.5px] border-dashed px-1 py-1.5"
        [class]="
          view.today
            ? 'rounded-tl-[11px] border-review bg-review text-review-on'
            : 'rounded-tl-[11px] border-review/45 bg-review-soft/80 text-review-ink'
        "
        [class.rounded-bl-[11px]]="layout() === 'inline' || view.ended"
        aria-hidden="true"
      >
        <span class="text-[0.6875rem] font-bold leading-[0.875rem]">{{ view.today ? 'Today' : view.month }}</span>
        <span class="font-serif text-[1.375rem] font-semibold leading-6 tabular-nums">{{ view.day }}</span>
      </div>
      <div
        class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 py-2.5 pl-3.5 pr-3"
        [class.py-3]="layout() === 'stack'"
      >
        <div class="min-w-0 flex-[1_1_12rem]">
          <h4 class="text-sm font-bold leading-5">{{ session().name }}</h4>
          <p
            class="mt-0.5 flex flex-col gap-0.5 text-xs text-ink-muted"
            [class.sm:flex-row]="layout() === 'inline'"
            [class.sm:gap-3]="layout() === 'inline'"
          >
            <span class="inline-flex items-center gap-1 tabular-nums">
              <mat-icon class="!h-3.5 !w-3.5 !text-sm !leading-none text-review-ink" aria-hidden="true">
                schedule
              </mat-icon>
              {{ view.when }}
            </span>
            @if (view.place) {
              <span class="inline-flex min-w-0 items-center gap-1">
                <mat-icon class="!h-3.5 !w-3.5 shrink-0 !text-sm !leading-none text-review-ink" aria-hidden="true">
                  location_on
                </mat-icon>
                <span class="truncate">{{ view.place }}</span>
              </span>
            }
          </p>
        </div>
        @if (layout() === 'inline') {
          <span class="flex flex-wrap items-center gap-2">
            <ng-container *ngTemplateOutlet="extra" />
            <ng-container *ngTemplateOutlet="action" />
          </span>
        }
      </div>
      @if (layout() === 'stack' && !view.ended) {
        <div class="col-span-2 flex flex-col gap-2 border-t-[1.5px] border-dashed border-review/30 px-3 pb-3 pt-2.5">
          <ng-container *ngTemplateOutlet="extra; context: { full: true }" />
          <ng-container *ngTemplateOutlet="action; context: { full: true }" />
        </div>
      } @else if (layout() === 'stack' && materialLabel()) {
        <div class="col-span-2 border-t-[1.5px] border-dashed border-review/30 px-3 pb-3 pt-2.5">
          <ng-container *ngTemplateOutlet="extra; context: { full: true }" />
        </div>
      }
    </article>

    <ng-template #extra let-full="full">
      @if (materialLabel(); as label) {
        <button
          type="button"
          [class]="joinClass + ' border-brand/25 bg-surface-raised/70 text-ink hover:border-brand/70'"
          [class.w-full]="full"
          [attr.aria-label]="label + ' for ' + session().name"
          (click)="materialOpen.emit()"
        >
          <mat-icon class="mas-icon-sm" aria-hidden="true">slideshow</mat-icon>
          {{ label }}
        </button>
      }
    </ng-template>

    <ng-template #action let-full="full">
      @if (view.ended) {
        <span class="rounded-full border border-ink-muted/45 px-2 py-0.5 text-xs font-bold text-ink-muted">Ended</span>
      } @else if (view.link) {
        <a
          [href]="view.link"
          target="_blank"
          rel="noopener noreferrer"
          [class]="
            joinClass +
            (view.today
              ? ' border-brand-strong bg-brand-strong text-brand-on hover:bg-brand'
              : ' border-brand/70 bg-surface-raised text-brand-strong hover:border-brand')
          "
          [class.w-full]="full"
          [attr.aria-label]="view.joinLabel + ': ' + session().name + ' (opens in a new tab)'"
        >
          <mat-icon class="mas-icon-sm" aria-hidden="true">videocam</mat-icon>
          {{ view.joinLabel }}
          <mat-icon class="mas-icon-sm" aria-hidden="true">open_in_new</mat-icon>
        </a>
      } @else {
        <span
          class="inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-dashed border-ink-muted/55 px-3 text-xs font-bold text-ink-muted"
          [class.w-full]="full"
        >
          <mat-icon class="mas-icon-sm" aria-hidden="true">location_on</mat-icon>
          In-person only
        </span>
      }
    </ng-template>
  `,
  host: { class: 'block' },
})
export class SessionTicketComponent {
  readonly session = input.required<ProgramSessionView>();
  readonly layout = input<SessionTicketLayout>('inline');
  readonly now = input<Date>(new Date());
  readonly materialLabel = input<string | null>(null);
  readonly materialOpen = output<void>();
  readonly joinClass = JOIN;
  readonly ticket = computed(() => sessionTicketView(this.session(), this.now()));
}
