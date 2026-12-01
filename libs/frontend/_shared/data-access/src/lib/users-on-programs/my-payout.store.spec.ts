import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DEFAULT_PROGRAM_SETUP, MyPayout } from '@mas/models';
import { MonthlyProgressStore } from './monthly-progress.store';
import { myPayoutStatus, MyPayoutStore } from './my-payout.store';

const paid: MyPayout['payment'] = {
  id: 'payment-1',
  amount: 1000,
  paidAt: new Date(2026, 10, 12, 12),
  checkNumber: '1048',
  paidBy: 'Frontline Housing',
  proofs: [
    { id: 'proof-1', name: 'check.jpg', type: 'image/jpeg' },
    { id: 'proof-2', name: 'stub.pdf', type: 'application/pdf' },
  ],
  stage: 'final',
};

describe('myPayoutStatus', () => {
  it('follows the goal until the payment is recorded', () => {
    const payout = (savingsGoal: number | null, payment: MyPayout['payment']): MyPayout => ({
      savingsGoal,
      payment,
      payments: payment ? [payment] : [],
      setup: DEFAULT_PROGRAM_SETUP,
    });
    expect(myPayoutStatus(payout(1000, null), 820)).toBe('saving');
    expect(myPayoutStatus(payout(1000, null), 1000)).toBe('ready');
    expect(myPayoutStatus(payout(null, paid), 0)).toBe('paid');
    expect(myPayoutStatus(payout(null, null), 5000)).toBeNull();
  });
});

describe('MyPayoutStore', () => {
  let store: InstanceType<typeof MyPayoutStore>;
  let http: HttpTestingController;
  const checkpoints = signal([{ savedMoney: 500 }, { savedMoney: 320 }]);
  const url = '/api/users-on-programs/program/program-1/my-payout';

  beforeEach(() => {
    URL.createObjectURL = jest.fn(() => 'blob:check');
    URL.revokeObjectURL = jest.fn();
    TestBed.configureTestingModule({
      providers: [
        MyPayoutStore,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LOCALE_ID, useValue: 'en-US' },
        { provide: MonthlyProgressStore, useValue: { checkpoints } },
      ],
    });
    store = TestBed.inject(MyPayoutStore);
    http = TestBed.inject(HttpTestingController);
    store.load('program-1');
  });
  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('lists payouts along the way, marking the ones already paid', () => {
    http.expectOne(url).flush({
      savingsGoal: 500,
      payment: null,
      payments: [{ ...paid, id: 'payment-2', amount: 200, stage: 'month-2' }],
      setup: {
        ...DEFAULT_PROGRAM_SETUP,
        savingsDestination: 'brokerage',
        midPayouts: [{ month: 2, amount: 200, proof: true }],
        creditBonusPayment: 'separate',
      },
    });
    expect(store.view()?.brokerage).toBe(true);
    expect(store.view()?.milestones).toEqual([
      {
        key: 'month-2',
        label: 'After month 2',
        amountLabel: '$200',
        paymentId: 'payment-2',
        paidOnLabel: 'Nov 12, 2026',
        proofIds: ['proof-1', 'proof-2'],
      },
      {
        key: 'credit-bonus',
        label: 'Credit bonus',
        amountLabel: '$100',
        paymentId: null,
        paidOnLabel: '',
        proofIds: [],
      },
    ]);
  });

  it('shows how far the participant is from the goal', () => {
    http.expectOne(url).flush({ savingsGoal: 1000, payment: null });
    expect(store.view()).toEqual(
      expect.objectContaining({
        status: 'saving',
        savedLabel: '$820',
        goalLabel: '$1,000',
        toGoLabel: '$180 to go',
        percent: 82,
        payment: null,
      }),
    );
  });

  it('stays hidden when the program has no goal and no payment', () => {
    http.expectOne(url).flush({ savingsGoal: null, payment: null });
    expect(store.view()).toBeNull();
  });

  it('describes the payment and loads every proof', () => {
    http.expectOne(url).flush({ savingsGoal: 1000, payment: paid });
    expect(store.view()?.payment).toEqual({
      amountLabel: '$1,000.00',
      paidOnLabel: 'Nov 12, 2026',
      checkLabel: '#1048',
      paidBy: 'Frontline Housing',
      proofCount: 2,
    });
    store.loadProofs();
    http.expectOne(`${url}/proofs/proof-1`).flush(new Blob(['x'], { type: 'image/jpeg' }));
    http.expectOne(`${url}/proofs/proof-2`).flush(new Blob(['y'], { type: 'application/pdf' }));
    expect(store.proofs()).toEqual([
      { id: 'proof-1', url: 'blob:check', name: 'check.jpg', isImage: true },
      { id: 'proof-2', url: 'blob:check', name: 'stub.pdf', isImage: false },
    ]);
  });
});
