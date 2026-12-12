import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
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
        @if (view.showGoal) {
          <div class="p-4 sm:p-5">
            @if (view.status === 'ready') {
              <p class="text-3xl font-black tabular-nums">{{ view.savedLabel }} saved</p>
              <p class="mt-1 max-w-prose text-sm text-ink-muted">
                You reached the {{ view.goalLabel }} savings goal. Your program team will send your payout, and a photo
                of the check will show here.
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
        }
        @if (view.showGoal && view.payments.length) {
          <div class="border-t border-outline/55"></div>
        }
        @if (view.payments.length) {
          <ul class="grid gap-3 p-4 sm:grid-cols-2 sm:p-5" aria-label="Your payments">
            @for (payment of view.payments; track payment.id) {
              <li class="flex min-w-0 flex-col gap-1.5 rounded-xl border border-outline/65 bg-surface-raised/60 p-4">
                <span class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-bold text-ink-muted">{{ payment.label }}</span>
                  <span [class]="pills.paid.className">
                    <mat-icon class="mas-icon-sm" aria-hidden="true">check_circle</mat-icon>
                    Paid {{ payment.paidOnLabel }}
                  </span>
                </span>
                <span class="text-2xl font-black tabular-nums">{{ payment.amountLabel }}</span>
                @if (payment.checkLabel || payment.paidBy) {
                  <span class="text-xs text-ink-muted">
                    {{ payment.checkLabel }}{{ payment.checkLabel && payment.paidBy ? ' · ' : ''
                    }}{{ payment.paidBy ? 'from ' + payment.paidBy : '' }}
                  </span>
                }
                @if (payment.proofIds.length) {
                  <span class="mt-1 flex flex-wrap gap-2" role="group" [attr.aria-label]="'Proof for ' + payment.label">
                    @for (proofId of payment.proofIds; track proofId; let index = $index) {
                      @let proof = proofs().get(proofId);
                      @if (proof) {
                        <a
                          [href]="proof.url"
                          target="_blank"
                          rel="noopener"
                          class="flex h-14 w-14 items-center justify-center overflow-hidden rounded-lg border border-brand/25 bg-surface-raised/70 transition-colors hover:border-brand/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                          [attr.aria-label]="'Open proof ' + (index + 1) + ', ' + proof.name"
                        >
                          @if (proof.isImage) {
                            <img [src]="proof.url" alt="" class="h-full w-full object-cover" />
                          } @else {
                            <mat-icon class="mas-icon-md text-brand-strong" aria-hidden="true">description</mat-icon>
                          }
                        </a>
                      } @else {
                        <button
                          type="button"
                          class="flex h-14 w-14 items-center justify-center rounded-lg border border-brand/25 bg-surface-raised/70 text-brand-strong hover:border-brand/70 motion-reduce:animate-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                          [class.animate-pulse]="payout.proofLoading()"
                          [attr.aria-label]="'Open proof ' + (index + 1)"
                          (click)="payout.openProof(proofId)"
                        >
                          <mat-icon class="mas-icon-md" aria-hidden="true">open_in_new</mat-icon>
                        </button>
                      }
                    }
                  </span>
                }
              </li>
            }
          </ul>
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
  readonly proofs = computed(() => new Map(this.payout.proofs().map((proof) => [proof.id, proof])));

  readonly loadEffect = effect(() => {
    const programId = this.programId();
    untracked(() => this.payout.load(programId));
  });

  private loadedProofsFor = '';

  readonly proofEffect = effect(() => {
    const payments = this.payout.payout()?.payments ?? [];
    const key = payments.flatMap(({ proofs }) => proofs.map(({ id }) => id)).join(',');
    untracked(() => {
      if (!key || key === this.loadedProofsFor) return;
      this.loadedProofsFor = key;
      this.payout.loadProofs();
    });
  });
}
