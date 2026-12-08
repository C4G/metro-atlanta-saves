import { ChangeDetectionStrategy, Component, computed, inject, input, LOCALE_ID } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { ProgramSetup } from '@mas/models';
import { money } from './setup-editor.component';

export type SetupSummaryRow = { icon: string; label: string; value: string; on: boolean };

export const setupSummaryRows = (setup: ProgramSetup, months: number, locale: string): SetupSummaryRow[] => [
  {
    icon: 'savings',
    label: 'Savings goal',
    value:
      setup.savingsRule === 'monthly'
        ? `${money(setup.savingsAmount, locale)} every month, ${money(setup.savingsAmount * months, locale)} in all`
        : `${money(setup.savingsAmount, locale)} by the end`,
    on: true,
  },
  {
    icon: 'account_balance',
    label: 'Where savings go',
    value:
      setup.savingsDestination === 'brokerage'
        ? 'Brokerage account, with a statement each month'
        : 'Savings account, with a receipt each month',
    on: true,
  },
  { icon: 'trending_up', label: 'Income', value: setup.income ? 'On · start and end' : 'Off', on: setup.income },
  {
    icon: 'credit_score',
    label: 'Credit score',
    value: setup.creditScore ? 'On · asked every month' : 'Off · participants aren’t asked for a credit score',
    on: setup.creditScore,
  },
  ...(setup.creditScore
    ? [
        {
          icon: 'redeem',
          label: 'Credit bonus',
          value: setup.creditBonus
            ? `${money(setup.creditBonus.amount, locale)} for a rise of ${setup.creditBonus.points} points or more, ${setup.creditBonusPayment === 'separate' ? 'as its own payment' : 'with the graduation payout'}`
            : 'No credit bonus',
          on: !!setup.creditBonus,
        },
      ]
    : []),
  {
    icon: 'percent',
    label: 'Match',
    value: `${setup.matchRule === 'saved' ? 'Equal to what they saved' : 'Fixed, when they reach the goal'}, up to ${money(setup.matchCap, locale)}`,
    on: true,
  },
  {
    icon: 'event_repeat',
    label: 'Payout schedule',
    value: setup.midPayouts.length
      ? `${setup.midPayouts.map(({ amount, month }) => `${money(amount, locale)} after month ${month}`).join(', ')}, the rest at graduation`
      : 'The whole match at graduation',
    on: true,
  },
  {
    icon: 'forum',
    label: 'Coordinator check-ins',
    value: setup.checkins === 'required' ? 'Every month' : 'Optional',
    on: true,
  },
  { icon: 'videocam', label: 'Sessions', value: setup.sessionFormat === 'hybrid' ? 'Hybrid' : 'In person', on: true },
];

@Component({
  selector: 'mas-setup-summary',
  imports: [MatIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dl class="flex flex-col">
      @for (row of rows(); track row.label) {
        <div
          class="grid gap-x-5 gap-y-0.5 border-t border-outline/50 py-3 first:border-t-0 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]"
        >
          <dt class="flex items-center gap-2 text-sm font-bold">
            <mat-icon class="mas-icon-sm text-ink-subtle" aria-hidden="true">{{ row.icon }}</mat-icon>
            {{ row.label }}
          </dt>
          <dd class="text-sm" [class]="row.on ? 'text-ink-muted' : 'text-ink-subtle'">{{ row.value }}</dd>
        </div>
      }
    </dl>
  `,
  host: { class: 'block' },
})
export class SetupSummaryComponent {
  readonly setup = input.required<ProgramSetup>();
  readonly months = input.required<number>();
  private readonly locale = inject(LOCALE_ID);
  readonly rows = computed(() => setupSummaryRows(this.setup(), this.months(), this.locale));
}
