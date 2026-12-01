import { ChangeDetectionStrategy, Component, effect, inject, input, untracked } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { SectionPanelComponent } from '@mas/frontend-shared-components';
import { MyPayoutStatus, MyPayoutStore } from '@mas/frontend-shared-data-access';

const PILL =
  'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-bold';

const PAYOUT_PILLS: Record<MyPayoutStatus, { label: string; icon: string; className: string }> = {
  saving: { label: 'Keep saving', icon: 'savings', className: `${PILL} border-ink-muted/45 text-ink-muted` },
  ready: {
    label: 'Goal reached',
    icon: 'hourglass_top',
    className: `${PILL} border-review/45 bg-review-soft text-review-ink`,
  },
  paid: {
    label: 'Paid',
    icon: 'check_circle',
    className: `${PILL} border-transparent bg-brand-soft/80 text-brand-strong`,
  },
};

@Component({
  selector: 'mas-payout-panel',
  imports: [MatIcon, SectionPanelComponent],
  providers: [MyPayoutStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (payout.view(); as view) {
      @let pill = pills[view.status];
      <mas-section-panel heading="Program payout" headingId="payout-heading">
        <span panelActions [class]="pill.className">
          <mat-icon class="mas-icon-sm" aria-hidden="true">{{ pill.icon }}</mat-icon>
          {{ pill.label }}
        </span>
        <div class="grid items-center gap-5 p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          @if (view.payment; as payment) {
            <div class="min-w-0">
              <p class="text-3xl font-black tabular-nums">{{ payment.amountLabel }}</p>
              <p class="mt-1 text-sm text-ink-muted">
                Your end-of-program payout{{ payment.paidBy ? ' from ' + payment.paidBy : '' }}.
              </p>
              <dl class="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                <dt class="text-ink-muted">Paid on</dt>
                <dd class="font-bold">{{ payment.paidOnLabel }}</dd>
                @if (payment.checkLabel) {
                  <dt class="text-ink-muted">Check</dt>
                  <dd class="font-bold tabular-nums">{{ payment.checkLabel }}</dd>
                }
                <dt class="text-ink-muted">You saved</dt>
                <dd class="font-bold tabular-nums">{{ view.savedLabel }}</dd>
              </dl>
              @if (payout.proof(); as proof) {
                <a
                  [href]="proof.url"
                  target="_blank"
                  rel="noopener"
                  class="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-brand/70 bg-surface-raised px-3 text-xs font-bold text-brand-strong transition-colors hover:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <mat-icon class="mas-icon-sm" aria-hidden="true">open_in_new</mat-icon>
                  View proof of payment
                </a>
              }
            </div>
            @if (payout.proof(); as proof) {
              @if (proof.isImage) {
                <a
                  [href]="proof.url"
                  target="_blank"
                  rel="noopener"
                  class="block rotate-[-1deg] overflow-hidden rounded-xl bg-ink/5 p-1.5 shadow-sm transition-transform hover:rotate-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand motion-reduce:transition-none"
                  aria-label="Open the photo of your check full size"
                >
                  <img [src]="proof.url" alt="Photo of your check" class="max-h-56 w-full rounded-lg object-contain" />
                </a>
              } @else {
                <a
                  [href]="proof.url"
                  target="_blank"
                  rel="noopener"
                  class="flex items-center gap-3 rounded-xl border border-brand/25 bg-surface-raised/70 p-3 text-sm font-bold hover:border-brand/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <mat-icon class="mas-icon-md text-brand-strong" aria-hidden="true">description</mat-icon>
                  <span class="min-w-0 flex-1 truncate">{{ payment.proofName }}</span>
                  <mat-icon class="mas-icon-sm text-ink-muted" aria-hidden="true">open_in_new</mat-icon>
                </a>
              }
            } @else if (payout.proofLoading()) {
              <div class="aspect-[2.3/1] animate-pulse rounded-xl bg-ink/5 motion-reduce:animate-none"></div>
            }
          } @else {
            <div class="min-w-0">
              @if (view.status === 'ready') {
                <p class="text-3xl font-black tabular-nums">{{ view.savedLabel }} saved</p>
                <p class="mt-1 max-w-prose text-sm text-ink-muted">
                  You reached the {{ view.goalLabel }} savings goal. Your program team will send your payout, and a
                  photo of the check will show here.
                </p>
              } @else {
                <p class="text-3xl font-black tabular-nums">
                  {{ view.savedLabel }}
                  <span class="text-base font-bold text-ink-muted">of {{ view.goalLabel }}</span>
                </p>
                <p class="mt-1 max-w-prose text-sm text-ink-muted">
                  Save {{ view.goalLabel }} by the end of the program to receive the payout.
                </p>
              }
              <div
                class="mt-4 h-2.5 overflow-hidden rounded-full bg-ink/10"
                role="progressbar"
                aria-label="Savings toward the goal"
                [attr.aria-valuenow]="view.percent"
                aria-valuemin="0"
                aria-valuemax="100"
              >
                <span class="block h-full rounded-full bg-brand" [style.width.%]="view.percent"></span>
              </div>
              <p class="mt-1.5 flex justify-between text-xs font-bold text-ink-muted">
                <span [class.text-brand-strong]="view.status === 'ready'">
                  {{ view.status === 'ready' ? 'Goal met' : view.toGoLabel }}
                </span>
                <span>Goal {{ view.goalLabel }}</span>
              </p>
            </div>
            <div
              class="flex aspect-[2.3/1] items-center justify-center gap-1.5 rounded-xl border border-dashed border-outline text-xs font-bold text-ink-muted max-md:hidden"
            >
              <mat-icon class="mas-icon-sm" aria-hidden="true">image</mat-icon>
              The check photo will appear here
            </div>
          }
        </div>
        @if (view.milestones.length) {
          <div class="border-t border-outline/55 p-4 sm:p-5">
            <h3 class="text-sm font-bold">Payouts along the way</h3>
            <ul class="mt-2.5 grid gap-2.5 sm:grid-cols-2">
              @for (milestone of view.milestones; track milestone.key) {
                <li class="flex flex-col gap-1 rounded-xl border border-outline/65 bg-surface-raised/60 p-3">
                  <span class="flex items-center justify-between gap-2">
                    <span class="text-xs font-bold text-ink-muted">{{ milestone.label }}</span>
                    @if (milestone.paymentId) {
                      <span [class]="pills.paid.className">
                        <mat-icon class="mas-icon-sm" aria-hidden="true">check_circle</mat-icon>
                        Paid {{ milestone.paidOnLabel }}
                      </span>
                    } @else {
                      <span [class]="pills.saving.className">Not paid yet</span>
                    }
                  </span>
                  <span class="text-xl font-black tabular-nums">{{ milestone.amountLabel }}</span>
                  @if (milestone.paymentId) {
                    <button
                      type="button"
                      class="inline-flex items-center gap-1.5 self-start text-xs font-bold text-brand-strong hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      (click)="payout.openProof(milestone.paymentId)"
                    >
                      <mat-icon class="mas-icon-sm" aria-hidden="true">open_in_new</mat-icon>
                      View proof of payment
                    </button>
                  } @else if (view.brokerage) {
                    <span class="text-xs text-ink-muted">Deposit it into your brokerage account once it arrives.</span>
                  }
                </li>
              }
            </ul>
          </div>
        }
      </mas-section-panel>
    }
  `,
  host: { class: 'block' },
})
export class PayoutPanelComponent {
  readonly programId = input.required<string>();
  readonly payout = inject(MyPayoutStore);
  readonly pills = PAYOUT_PILLS;

  readonly loadEffect = effect(() => {
    const programId = this.programId();
    untracked(() => this.payout.load(programId));
  });

  readonly proofEffect = effect(() => {
    const paid = this.payout.view()?.status === 'paid';
    untracked(() => {
      if (paid && !this.payout.proof() && !this.payout.proofLoading()) this.payout.loadProof();
    });
  });
}
