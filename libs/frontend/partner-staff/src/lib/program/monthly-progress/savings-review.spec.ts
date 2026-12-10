import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TaskReviewStore } from '@mas/frontend-shared-data-access';
import { parseAmount, SavingsReviewComponent, SavingsReviewEntry } from './savings-review.component';

describe('parseAmount', () => {
  it('reads amounts staff type, with or without a dollar sign', () => {
    expect(parseAmount('180')).toBe(180);
    expect(parseAmount(' $1,250.50 ')).toBe(1250.5);
    expect(parseAmount('0')).toBe(0);
  });

  it('refuses negative, fractional cent and empty amounts', () => {
    expect(parseAmount('-5')).toBeNull();
    expect(parseAmount('1.005')).toBeNull();
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('2000000')).toBeNull();
  });
});

describe('SavingsReviewComponent', () => {
  const reviewSavings = jest.fn();
  const checkpoint = (overrides: Record<string, unknown> = {}) =>
    ({
      id: 'month-2',
      name: 'Month 2',
      savedMoney: null,
      reportedSavedMoney: null,
      savingsConfirmedAt: null,
      savingsRejectedAt: null,
      savingsConfirmedBy: null,
      creditScore: null,
      application: null,
      updatedAt: new Date('2027-04-02T12:00:00Z'),
      images: [],
      ...overrides,
    }) as SavingsReviewEntry['checkpoint'];

  const render = (entry: SavingsReviewEntry) => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: TaskReviewStore,
          useValue: { reviewSavings, savingsSaving: signal(null), savingsError: signal('') },
        },
      ],
    });
    const fixture = TestBed.createComponent(SavingsReviewComponent);
    fixture.componentRef.setInput('entry', entry);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const button = (name: string) =>
      Array.from(element.querySelectorAll('button')).find((item) => item.textContent?.trim().endsWith(name)) as
        | HTMLButtonElement
        | undefined;
    const type = (value: string) => {
      const input = element.querySelector('input') as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    return { fixture, element, button, type };
  };

  afterEach(() => {
    reviewSavings.mockReset();
    TestBed.resetTestingModule();
  });

  it('starts from the amount the participant entered and approves with what staff confirm', () => {
    const { element, button, type } = render({
      id: 'person-1',
      name: 'Maya Johnson',
      month: 2,
      savings: 'waiting',
      checkpoint: checkpoint({ reportedSavedMoney: 200 }),
    });
    expect((element.querySelector('input') as HTMLInputElement).value).toBe('200');
    expect(element.textContent).toContain('Maya Johnson reported $200.00');

    type('180');
    button('Approve and save')?.click();
    expect(reviewSavings).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'approve', checkpointId: 'month-2', savedMoney: 180 }),
    );
  });

  it('explains a bad amount instead of saving it', () => {
    const { fixture, element, button, type } = render({
      id: 'person-1',
      name: 'Maya Johnson',
      month: 2,
      savings: 'waiting',
      checkpoint: checkpoint(),
    });
    type('-4');
    button('Approve and save')?.click();
    fixture.detectChanges();
    expect(reviewSavings).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Enter an amount of 0 or more');
  });

  it('asks before sending a statement back', () => {
    const { fixture, element, button } = render({
      id: 'person-1',
      name: 'Maya Johnson',
      month: 2,
      savings: 'waiting',
      checkpoint: checkpoint(),
    });
    button('Not accepted')?.click();
    fixture.detectChanges();
    expect(reviewSavings).not.toHaveBeenCalled();
    expect(element.textContent).toContain('Send the receipt back?');
    button('Send it back')?.click();
    expect(reviewSavings).toHaveBeenCalledWith({ action: 'reject', checkpointId: 'month-2' });
  });

  it('shows who confirmed an amount and lets staff change it', () => {
    const { fixture, element, button, type } = render({
      id: 'person-1',
      name: 'Maya Johnson',
      month: 2,
      savings: 'confirmed',
      checkpoint: checkpoint({
        savedMoney: 180,
        savingsConfirmedAt: new Date('2027-04-03T15:00:00Z'),
        savingsConfirmedBy: { firstName: 'Dana', lastName: 'Brooks' },
      }),
    });
    expect(element.textContent).toContain('$180.00');
    expect(element.textContent).toMatch(/Approved by Dana Brooks\s+on Apr 3, 2027/);

    button('Change amount')?.click();
    fixture.detectChanges();
    type('175.25');
    button('Save amount')?.click();
    expect(reviewSavings).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'edit', checkpointId: 'month-2', userId: 'person-1', savedMoney: 175.25 }),
    );
  });

  it('lets staff enter an amount when there is no statement yet', () => {
    const { element, button, type } = render({
      id: 'person-1',
      name: 'Maya Johnson',
      month: 3,
      savings: 'none',
      checkpoint: null,
    });
    expect(element.textContent).toContain('You can still enter the amount');
    expect(button('Not accepted')).toBeUndefined();
    type('95');
    button('Save amount')?.click();
    expect(reviewSavings).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'edit', checkpointId: null, userId: 'person-1', month: 3, savedMoney: 95 }),
    );
  });

  it('lets staff enter an amount after sending the statement back', () => {
    const { element, button, type } = render({
      id: 'person-1',
      name: 'Maya Johnson',
      month: 2,
      savings: 'rejected',
      checkpoint: checkpoint({ reportedSavedMoney: 200, savingsRejectedAt: new Date('2027-04-03T15:00:00Z') }),
    });
    expect((element.querySelector('input') as HTMLInputElement).value).toBe('');
    expect(element.textContent).toContain('Maya Johnson was asked for a new receipt. You can still enter the amount.');
    type('60');
    button('Save amount')?.click();
    expect(reviewSavings).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'edit', checkpointId: 'month-2', savedMoney: 60 }),
    );
  });

  it('shows the step, and saves a credit score with the amount when the program tracks it', () => {
    const { fixture, element, button, type } = render({
      id: 'person-1',
      name: 'Maya Johnson',
      month: 2,
      savings: 'waiting',
      checkpoint: checkpoint({ reportedSavedMoney: 200, creditScore: 612 }),
    });
    fixture.componentRef.setInput('tracksCredit', true);
    fixture.detectChanges();
    expect(element.querySelector('mas-receipt-tracker')?.textContent).toContain('Pending approval');
    const credit = element.querySelector('input[inputmode=numeric]') as HTMLInputElement;
    expect(credit.value).toBe('612');
    credit.value = '640';
    credit.dispatchEvent(new Event('input'));
    type('200');
    button('Approve and save')?.click();
    expect(reviewSavings).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'approve', savedMoney: 200, creditScore: 640 }),
    );
  });
});
