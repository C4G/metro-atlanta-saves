import { TestBed } from '@angular/core/testing';
import { DEFAULT_PROGRAM_SETUP, ProgramSetup } from '@mas/models';
import { nextMidMonth, payoutSummary, positive, SetupEditorComponent } from './setup-editor.component';
import { setupSummaryRows } from './setup-summary.component';
import { addWorkshop } from './workshops-editor.component';
import { stageChoices } from '../manage/payment-form.component';
import { checkinDate, workshopProgress } from '../manage/participant-tracker.component';

const setup = (overrides: Partial<ProgramSetup> = {}): ProgramSetup => ({ ...DEFAULT_PROGRAM_SETUP, ...overrides });

describe('setup helpers', () => {
  it('describes when the match is paid', () => {
    expect(payoutSummary(setup(), 'en-US')).toBe('Participants get the whole match, up to $600, at graduation.');
    expect(payoutSummary(setup({ matchCap: 500, midPayouts: [{ month: 2, amount: 200, proof: true }] }), 'en-US')).toBe(
      'Participants get $200 after month 2, then the rest, up to $300, at graduation.',
    );
  });

  it('picks the next free month for a payout before graduation', () => {
    expect(nextMidMonth(setup(), 6)).toBe(2);
    expect(nextMidMonth(setup({ midPayouts: [{ month: 2, amount: 200, proof: true }] }), 6)).toBe(3);
    expect(nextMidMonth(setup(), 1)).toBeNull();
  });

  it('reads money typed by staff', () => {
    expect(positive('$1,500', 100)).toBe(1500);
    expect(positive('abc', 100)).toBe(100);
    expect(positive('-5', 100)).toBe(100);
  });

  it('summarises a setup for partner staff, marking what is off', () => {
    const rows = setupSummaryRows(setup({ creditScore: false, creditBonus: null, income: false }), 5, 'en-US');
    expect(rows.find(({ label }) => label === 'Savings goal')?.value).toBe('$100 every month, $500 in all');
    expect(rows.find(({ label }) => label === 'Credit score')).toEqual(
      expect.objectContaining({ value: 'Off · participants aren’t asked for a credit score', on: false }),
    );
    expect(rows.some(({ label }) => label === 'Credit bonus')).toBe(false);
    expect(rows.map(({ label }) => label).slice(2, 4)).toEqual(['Income', 'Credit score']);
    const withBonus = setupSummaryRows(setup({ creditBonusPayment: 'separate' }), 6, 'en-US');
    expect(withBonus.find(({ label }) => label === 'Credit bonus')?.value).toBe(
      '$100 for a rise of 30 points or more, as its own payment',
    );
    expect(
      setupSummaryRows(setup({ creditBonus: null }), 6, 'en-US').find(({ label }) => label === 'Credit bonus')?.value,
    ).toBe('No credit bonus');
  });

  it('adds workshops once, ignoring case and spaces', () => {
    expect(addWorkshop(['Budgeting'], '  Credit   basics ')).toEqual(['Budgeting', 'Credit basics']);
    const same = ['Budgeting'];
    expect(addWorkshop(same, 'budgeting')).toBe(same);
  });

  it('offers each payout once when recording a payment', () => {
    const choices = stageChoices(
      setup({ midPayouts: [{ month: 2, amount: 200, proof: true }], creditBonusPayment: 'separate' }),
      ['month-2'],
    );
    expect(choices.map(({ key, label, paid }) => [key, label, paid])).toEqual([
      ['month-2', 'After month 2 · $200', true],
      ['final', 'At graduation', false],
      ['credit-bonus', 'Credit bonus · $100', false],
    ]);
  });

  it('counts workshops attended and saves check-in dates at noon', () => {
    expect(
      workshopProgress({
        workshops: [
          { name: 'A', attendedAt: 'x' },
          { name: 'B', attendedAt: null },
        ],
        checkins: [],
      }),
    ).toBe('1 of 2');
    expect(new Date(checkinDate('2026-10-15')).getHours()).toBe(12);
  });
});

describe('SetupEditorComponent', () => {
  const render = (value: ProgramSetup, months = 6) => {
    const fixture = TestBed.createComponent(SetupEditorComponent);
    const changes: ProgramSetup[] = [];
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('months', months);
    fixture.componentInstance.valueChange.subscribe((next) => changes.push(next));
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const button = (name: string) =>
      Array.from(element.querySelectorAll('button')).find(
        (item) => item.textContent?.trim().endsWith(name) || item.getAttribute('aria-label') === name,
      ) as HTMLButtonElement;
    return { fixture, element, changes, button };
  };

  it('turns the credit score off and on, with or without a bonus', () => {
    const { changes, button, element } = render(setup());
    expect(element.textContent).toContain('$600 over 6 months');
    button('No credit bonus').click();
    expect(changes.at(-1)?.creditBonus).toBeNull();
    button('Credit score').click();
    expect(changes.at(-1)).toEqual(expect.objectContaining({ creditScore: false, creditBonus: null }));
  });

  it('offers no credit bonus next to the ways of paying it', () => {
    const { changes, button, fixture, element } = render(setup());
    button('No credit bonus').click();
    expect(changes.at(-1)?.creditBonus).toBeNull();

    fixture.componentRef.setInput('value', changes.at(-1));
    fixture.detectChanges();
    expect(button('No credit bonus').getAttribute('aria-pressed')).toBe('true');
    button('As its own payment').click();
    expect(changes.at(-1)).toEqual(
      expect.objectContaining({ creditBonus: { amount: 100, points: 30 }, creditBonusPayment: 'separate' }),
    );

    fixture.componentRef.setInput('value', changes.at(-1));
    fixture.detectChanges();
    const amount = Array.from(element.querySelectorAll('label'))
      .find((label) => label.textContent?.includes('Bonus amount'))
      ?.querySelector('input') as HTMLInputElement;
    amount.value = '150';
    amount.dispatchEvent(new Event('change'));
    expect(changes.at(-1)?.creditBonus).toEqual({ amount: 150, points: 30 });
  });

  it('keeps each explanation behind its info icon', () => {
    const { fixture, element, button } = render(setup());
    expect(element.textContent).not.toContain('What participants aim to save');
    button('About savings goal').click();
    fixture.detectChanges();
    expect(document.body.textContent).toContain('What participants aim to save');
    expect(button('About savings goal').getAttribute('aria-expanded')).toBe('true');
  });

  it('adds a payout before graduation and moves it between months', () => {
    const { changes, button, fixture } = render(setup({ matchCap: 500 }));
    button('Add a payout before graduation').click();
    expect(changes.at(-1)?.midPayouts).toEqual([{ month: 2, amount: 200, proof: true }]);

    fixture.componentRef.setInput('value', changes.at(-1));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('end of month 6');
    button('Pay payout 1 a month later').click();
    expect(changes.at(-1)?.midPayouts[0].month).toBe(3);
    button('Remove payout 1').click();
    expect(changes.at(-1)?.midPayouts).toEqual([]);
  });
});
