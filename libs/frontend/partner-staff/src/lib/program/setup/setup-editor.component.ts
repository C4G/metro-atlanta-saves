import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { CreditBonusPayment, finalPayoutCap, MidPayout, ProgramSetup } from '@mas/models';
import { FieldHelpComponent } from '../ui/field-help.component';
import { CONTROL_SM, FIELD, SEGMENT, SEGMENT_BUTTON } from '../ui/staff-ui';

export const SETUP_ROW =
  'grid gap-x-5 gap-y-2.5 border-t border-outline/50 py-3.5 first:border-t-0 md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]';
export const SETUP_TITLE = 'flex items-center gap-2 text-sm font-bold';
export const SETUP_ICON = 'mas-icon-sm text-ink-muted';

export const money = (value: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);

export const payoutSummary = (setup: ProgramSetup) => {
  const rest = finalPayoutCap(setup);
  return setup.midPayouts.length
    ? `Participants get ${setup.midPayouts
        .map(({ amount, month }) => `${money(amount)} after month ${month}`)
        .join(', ')}, then the rest, up to ${money(rest)}, at graduation.`
    : `Participants get the whole match, up to ${money(setup.matchCap)}, at graduation.`;
};

export const nextMidMonth = (setup: ProgramSetup, months: number) =>
  [2, 3, 4, 1, 5, 6, 7, 8, 9, 10, 11].find(
    (month) => month < months && !setup.midPayouts.some((payout) => payout.month === month),
  ) ?? null;

export const positive = (value: string, fallback: number) => {
  const number = Number(value.replace(/[$,\s]/g, ''));
  return Number.isFinite(number) && number > 0 ? Math.round(number * 100) / 100 : fallback;
};

@Component({
  selector: 'mas-setup-editor',
  imports: [FieldHelpComponent, MatIcon, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let setup = value();
    <div class="flex flex-col gap-4">
      <section [class]="sectionClass" aria-labelledby="setup-tracking-heading">
        <h3 id="setup-tracking-heading" [class]="groupClass"><mat-icon class="mas-icon-sm" aria-hidden="true">savings</mat-icon>Savings and tracking</h3>
        <div>
          <div [class]="rowClass">
            <div>
              <p [class]="titleClass"><mat-icon [class]="iconClass" aria-hidden="true">savings</mat-icon>Savings goal <mas-field-help label="Savings goal" text="What participants aim to save. Set an amount for every month, or one total by the end of the program." /></p>
            </div>
            <div [class]="controlsClass">
              <div [class]="segmentClass" role="group" aria-label="Savings goal">
                <button type="button" [class]="segmentButtonClass" [attr.aria-pressed]="setup.savingsRule === 'monthly'" (click)="patch({ savingsRule: 'monthly' })">Every month</button>
                <button type="button" [class]="segmentButtonClass" [attr.aria-pressed]="setup.savingsRule === 'total'" (click)="patch({ savingsRule: 'total' })">Total by the end</button>
              </div>
              <label class="relative block w-28">
                <span class="sr-only">Savings amount</span>
                <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted" aria-hidden="true">$</span>
                <input #amount [class]="fieldClass + ' pl-7 tabular-nums'" inputmode="decimal" [value]="setup.savingsAmount" (change)="patch({ savingsAmount: positive(amount.value, setup.savingsAmount) })" />
              </label>
              <span class="text-xs text-ink-muted">{{ goalNote() }}</span>
            </div>
          </div>

          <div [class]="rowClass">
            <div>
              <p [class]="titleClass"><mat-icon [class]="iconClass" aria-hidden="true">account_balance</mat-icon>Where savings go <mas-field-help label="Where savings go" [text]="whereHelp()" /></p>
            </div>
            <div [class]="controlsClass">
              <div [class]="segmentClass" role="group" aria-label="Where savings go">
                <button type="button" [class]="segmentButtonClass" [attr.aria-pressed]="setup.savingsDestination === 'savings'" (click)="patch({ savingsDestination: 'savings' })">Savings account</button>
                <button type="button" [class]="segmentButtonClass" [attr.aria-pressed]="setup.savingsDestination === 'brokerage'" (click)="patch({ savingsDestination: 'brokerage' })">Brokerage account</button>
              </div>
            </div>
          </div>

          <div [class]="rowClass">
            <div>
              <p [class]="titleClass"><mat-icon [class]="iconClass" aria-hidden="true">trending_up</mat-icon>Income <mas-field-help label="Income" text="Participants enter their income at the start and the end of the program." /></p>
            </div>
            <div [class]="controlsClass">
              <ng-container *ngTemplateOutlet="toggle; context: { on: setup.income, label: 'Income', change: toggleIncome }" />
            </div>
          </div>

          <div [class]="rowClass">
            <div>
              <p [class]="titleClass"><mat-icon [class]="iconClass" aria-hidden="true">credit_score</mat-icon>Credit score <mas-field-help label="Credit score" text="Participants enter their credit score in each monthly update. Turning it off hides credit score everywhere in the program." /></p>
            </div>
            <div [class]="controlsClass">
              <ng-container *ngTemplateOutlet="toggle; context: { on: setup.creditScore, label: 'Credit score', change: toggleCredit }" />
            </div>
          </div>

          @if (setup.creditScore) {
            <div [class]="rowClass">
              <div>
                <p [class]="titleClass"><mat-icon [class]="iconClass" aria-hidden="true">redeem</mat-icon>Credit bonus <mas-field-help label="Credit bonus" text="An optional extra payout when a participant’s credit score rises by the points you set. Pay it with the graduation payout or as its own payment." /></p>
              </div>
              <div [class]="controlsClass">
                <div [class]="segmentClass" role="group" aria-label="How the credit bonus is paid">
                  <button type="button" [class]="segmentButtonClass" [attr.aria-pressed]="!setup.creditBonus" (click)="patch({ creditBonus: null })">No credit bonus</button>
                  <button type="button" [class]="segmentButtonClass" [attr.aria-pressed]="!!setup.creditBonus && setup.creditBonusPayment === 'final'" (click)="payBonus('final')">With the graduation payout</button>
                  <button type="button" [class]="segmentButtonClass" [attr.aria-pressed]="!!setup.creditBonus && setup.creditBonusPayment === 'separate'" (click)="payBonus('separate')">As its own payment</button>
                </div>
                @if (setup.creditBonus; as bonus) {
                  <span class="flex items-center gap-2.5">
                    <label class="relative block w-24">
                      <span class="sr-only">Bonus amount</span>
                      <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted" aria-hidden="true">$</span>
                      <input #bonusAmount [class]="fieldClass + ' pl-7 tabular-nums'" inputmode="decimal" [value]="bonus.amount" (change)="patch({ creditBonus: { amount: positive(bonusAmount.value, bonus.amount), points: bonus.points } })" />
                    </label>
                    <span class="text-xs text-ink-muted">for a rise of</span>
                    <label class="block w-20">
                      <span class="sr-only">Points</span>
                      <input #points [class]="fieldClass + ' tabular-nums'" inputmode="numeric" [value]="bonus.points" (change)="patch({ creditBonus: { amount: bonus.amount, points: positive(points.value, bonus.points) } })" />
                    </label>
                    <span class="text-xs text-ink-muted">points or more</span>
                  </span>
                }
              </div>
            </div>
          }
        </div>
      </section>

      <section [class]="sectionClass" aria-labelledby="setup-payouts-heading">
        <h3 id="setup-payouts-heading" [class]="groupClass"><mat-icon class="mas-icon-sm" aria-hidden="true">payments</mat-icon>Match and payouts</h3>
        <div>
          <div [class]="rowClass">
            <div>
              <p [class]="titleClass"><mat-icon [class]="iconClass" aria-hidden="true">percent</mat-icon>Match <mas-field-help label="Match" text="How the match is worked out: equal to what participants saved, or a fixed amount once they reach the goal. Either way it stops at the cap." /></p>
            </div>
            <div [class]="controlsClass">
              <div [class]="segmentClass" role="group" aria-label="Match">
                <button type="button" [class]="segmentButtonClass" [attr.aria-pressed]="setup.matchRule === 'saved'" (click)="patch({ matchRule: 'saved' })">Equal to what they saved</button>
                <button type="button" [class]="segmentButtonClass" [attr.aria-pressed]="setup.matchRule === 'goal'" (click)="patch({ matchRule: 'goal' })">Fixed, when they reach the goal</button>
              </div>
              <span class="text-xs text-ink-muted">up to</span>
              <label class="relative block w-28">
                <span class="sr-only">Match cap</span>
                <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted" aria-hidden="true">$</span>
                <input #cap [class]="fieldClass + ' pl-7 tabular-nums'" inputmode="decimal" [value]="setup.matchCap" (change)="patch({ matchCap: positive(cap.value, setup.matchCap) })" />
              </label>
            </div>
          </div>

          <ng-content select="[setupDates]" />

          <div [class]="rowClass">
            <div>
              <p [class]="titleClass"><mat-icon [class]="iconClass" aria-hidden="true">event_repeat</mat-icon>Payout schedule <mas-field-help label="Payout schedule" text="When participants receive the match. Graduation is always the last payout." /></p>
            </div>
            <div class="flex min-w-0 flex-col gap-2.5">
              <ol
                class="grid gap-1 rounded-xl bg-ink/5 px-3 pb-2 pt-2.5"
                [style.grid-template-columns]="'repeat(' + track().length + ', minmax(0, 1fr))'"
                aria-label="Payouts by month"
              >
                @for (cell of track(); track cell.month) {
                  <li class="flex flex-col items-center gap-1 text-[0.6875rem] font-bold text-ink-subtle">
                    <span class="h-4 whitespace-nowrap text-xs tabular-nums text-brand-strong">{{ cell.label }}</span>
                    <span
                      class="relative flex h-3 w-full items-center justify-center before:absolute before:h-0.5 before:bg-outline"
                      [class.before:left-1/2]="$first"
                      [class.before:left-0]="!$first"
                      [class.before:right-1/2]="$last"
                      [class.before:right-0]="!$last"
                      aria-hidden="true"
                    >
                      <span class="relative rounded-full" [class]="cell.pays ? 'h-3 w-3 bg-brand-strong ring-[3px] ring-brand-soft' : 'h-2 w-2 bg-outline'"></span>
                    </span>
                    <span>{{ cell.name }}</span>
                  </li>
                }
              </ol>
              @for (payout of setup.midPayouts; track payout.month; let index = $index) {
                <div class="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-brand/25 bg-surface-raised/70 px-3 py-2.5">
                  <span class="flex h-8 w-8 items-center justify-center rounded-full bg-brand-soft/80 text-sm font-black text-brand-strong" aria-hidden="true">{{ index + 1 }}</span>
                  <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                    <span class="font-bold">After month</span>
                    <span class="inline-flex items-center gap-0.5 rounded-[10px] border border-brand/25 bg-surface-raised/70 p-0.5">
                      <button type="button" class="flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40" [attr.aria-label]="'Pay payout ' + (index + 1) + ' a month earlier'" [disabled]="!canMove(payout, -1)" (click)="moveMid(index, -1)">
                        <mat-icon class="mas-icon-sm" aria-hidden="true">remove</mat-icon>
                      </button>
                      <output class="min-w-6 text-center font-bold tabular-nums" aria-live="polite">{{ payout.month }}</output>
                      <button type="button" class="flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-40" [attr.aria-label]="'Pay payout ' + (index + 1) + ' a month later'" [disabled]="!canMove(payout, 1)" (click)="moveMid(index, 1)">
                        <mat-icon class="mas-icon-sm" aria-hidden="true">add</mat-icon>
                      </button>
                    </span>
                    <label class="relative block w-24">
                      <span class="sr-only">Amount for payout {{ index + 1 }}</span>
                      <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted" aria-hidden="true">$</span>
                      <input #mid [class]="fieldClass + ' min-h-9 pl-7 tabular-nums'" inputmode="decimal" [value]="payout.amount" (change)="updateMid(index, { amount: positive(mid.value, payout.amount) })" />
                    </label>
                    <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-ink-muted">
                      <input type="checkbox" class="h-4 w-4 accent-brand" [checked]="payout.proof" (change)="updateMid(index, { proof: !payout.proof })" />
                      Ask for proof they deposited it
                    </label>
                  </div>
                  <button type="button" [class]="controlSmClass + ' !min-h-8 !w-8 !px-0'" [attr.aria-label]="'Remove payout ' + (index + 1)" (click)="removeMid(index)">
                    <mat-icon class="mas-icon-sm" aria-hidden="true">close</mat-icon>
                  </button>
                </div>
              }
              <div class="grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-3 rounded-xl border border-brand/55 bg-brand-soft/25 px-3 py-2.5">
                <span class="flex h-8 w-8 items-center justify-center rounded-full bg-brand-soft/80 text-brand-strong" aria-hidden="true">
                  <mat-icon class="mas-icon-sm">school</mat-icon>
                </span>
                <p class="flex flex-wrap gap-x-3 text-sm">
                  <span><span class="font-bold">At graduation</span> · end of month {{ months() }}</span>
                  <span class="text-ink-muted">
                    {{ setup.midPayouts.length ? 'The rest of the match, up to ' + money(rest()) : 'The whole match, up to ' + money(setup.matchCap) }}
                  </span>
                </p>
              </div>
              <button type="button" [class]="controlSmClass + ' self-start'" [disabled]="!canAddMid()" (click)="addMid()">
                <mat-icon class="mas-icon-sm" aria-hidden="true">add</mat-icon>
                Add a payout before graduation
              </button>
              <p class="text-xs text-ink-muted">{{ summary() }}</p>
            </div>
          </div>
        </div>
      </section>

      <section [class]="sectionClass" aria-labelledby="setup-running-heading">
        <h3 id="setup-running-heading" [class]="groupClass"><mat-icon class="mas-icon-sm" aria-hidden="true">groups</mat-icon>Check-ins and sessions</h3>
        <div>
          <div [class]="rowClass">
            <div>
              <p [class]="titleClass"><mat-icon [class]="iconClass" aria-hidden="true">forum</mat-icon>Coordinator check-ins <mas-field-help label="Coordinator check-ins" text="Staff record a check-in date and notes for each participant every month, or only when needed." /></p>
            </div>
            <div [class]="controlsClass">
              <div [class]="segmentClass" role="group" aria-label="Coordinator check-ins">
                <button type="button" [class]="segmentButtonClass" [attr.aria-pressed]="setup.checkins === 'required'" (click)="patch({ checkins: 'required' })">Every month</button>
                <button type="button" [class]="segmentButtonClass" [attr.aria-pressed]="setup.checkins === 'optional'" (click)="patch({ checkins: 'optional' })">Optional</button>
              </div>
            </div>
          </div>

          <div [class]="rowClass">
            <div>
              <p [class]="titleClass"><mat-icon [class]="iconClass" aria-hidden="true">videocam</mat-icon>Sessions <mas-field-help label="Sessions" text="The default format for new sessions. Each session can still be changed." /></p>
            </div>
            <div [class]="controlsClass">
              <div [class]="segmentClass" role="group" aria-label="Session format">
                <button type="button" [class]="segmentButtonClass" [attr.aria-pressed]="setup.sessionFormat === 'in_person'" (click)="patch({ sessionFormat: 'in_person' })">In person</button>
                <button type="button" [class]="segmentButtonClass" [attr.aria-pressed]="setup.sessionFormat === 'hybrid'" (click)="patch({ sessionFormat: 'hybrid' })">Hybrid</button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>

    <ng-template #toggle let-on="on" let-label="label" let-change="change">
      <button
        type="button"
        role="switch"
        class="inline-flex min-h-8 items-center gap-2.5 rounded-lg text-sm font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        [attr.aria-checked]="on"
        [attr.aria-label]="label"
        (click)="change()"
      >
        <span class="relative h-5 w-9 shrink-0 rounded-full transition-colors" [class]="on ? 'bg-brand-strong' : 'bg-ink/20'" aria-hidden="true">
          <span class="absolute top-0.5 h-4 w-4 rounded-full bg-surface-raised shadow-sm transition-[left] motion-reduce:transition-none" [class]="on ? 'left-[1.125rem]' : 'left-0.5'"></span>
        </span>
        {{ on ? 'On' : 'Off' }}
      </button>
    </ng-template>
  `,
  host: { class: 'block' },
})
export class SetupEditorComponent {
  readonly value = input.required<ProgramSetup>();
  readonly months = input.required<number>();
  readonly valueChange = output<ProgramSetup>();

  readonly money = money;
  readonly positive = positive;
  readonly fieldClass = FIELD;
  readonly segmentClass = SEGMENT + ' flex-wrap';
  readonly segmentButtonClass = SEGMENT_BUTTON;
  readonly controlSmClass = CONTROL_SM;
  readonly sectionClass = 'rounded-2xl border border-outline/60 bg-surface-raised/50 px-4 pb-1 pt-3.5 sm:px-5';
  readonly groupClass =
    'flex items-center gap-2 border-b border-outline/60 pb-3 text-sm font-bold text-brand-strong [&_mat-icon]:text-brand-strong';
  readonly rowClass = SETUP_ROW;
  readonly titleClass = SETUP_TITLE;
  readonly iconClass = SETUP_ICON;
  readonly whereHelp = computed(() =>
    this.value().savingsDestination === 'brokerage'
      ? 'Where participants keep their savings. They upload a brokerage statement each month as proof.'
      : 'Where participants keep their savings. They upload a bank receipt each month as proof.',
  );
  readonly controlsClass = 'flex min-w-0 flex-wrap items-center gap-2.5';

  readonly rest = computed(() => finalPayoutCap(this.value()));
  readonly summary = computed(() => payoutSummary(this.value()));
  readonly goalNote = computed(() => {
    const setup = this.value();
    return setup.savingsRule === 'monthly'
      ? `${money(setup.savingsAmount * this.months())} over ${this.months()} months`
      : `by the end of month ${this.months()}`;
  });
  readonly track = computed(() =>
    Array.from({ length: Math.max(this.months(), 1) }, (_, index) => {
      const month = index + 1;
      const last = month === this.months();
      const mid = this.value().midPayouts.find((payout) => payout.month === month);
      return {
        month,
        name: last ? 'Grad.' : `M${month}`,
        label: mid ? money(mid.amount) : last ? 'Rest' : '',
        pays: !!mid || last,
      };
    }),
  );
  readonly canAddMid = computed(() => nextMidMonth(this.value(), this.months()) !== null);

  readonly toggleCredit = () =>
    this.patch({
      creditScore: !this.value().creditScore,
      creditBonus: this.value().creditScore ? null : { amount: 100, points: 30 },
    });
  payBonus(creditBonusPayment: CreditBonusPayment): void {
    this.patch({ creditBonusPayment, creditBonus: this.value().creditBonus ?? { amount: 100, points: 30 } });
  }

  readonly toggleIncome = () => this.patch({ income: !this.value().income });

  patch(changes: Partial<ProgramSetup>): void {
    this.valueChange.emit({ ...this.value(), ...changes });
  }

  canMove(payout: MidPayout, step: number): boolean {
    const next = payout.month + step;
    return next >= 1 && next < this.months() && !this.value().midPayouts.some((item) => item.month === next);
  }

  addMid(): void {
    const month = nextMidMonth(this.value(), this.months());
    if (month === null) return;
    this.patch({
      midPayouts: [...this.value().midPayouts, { month, amount: 200, proof: true }].sort((a, b) => a.month - b.month),
    });
  }

  updateMid(index: number, changes: Partial<MidPayout>): void {
    this.patch({
      midPayouts: this.value().midPayouts.map((payout, position) =>
        position === index ? { ...payout, ...changes } : payout,
      ),
    });
  }

  moveMid(index: number, step: number): void {
    const payout = this.value().midPayouts[index];
    if (!payout || !this.canMove(payout, step)) return;
    this.patch({
      midPayouts: this.value()
        .midPayouts.map((item, position) => (position === index ? { ...item, month: item.month + step } : item))
        .sort((a, b) => a.month - b.month),
    });
  }

  removeMid(index: number): void {
    this.patch({ midPayouts: this.value().midPayouts.filter((_, position) => position !== index) });
  }
}
