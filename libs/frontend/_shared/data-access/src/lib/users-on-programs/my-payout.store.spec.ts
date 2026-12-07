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
  name: null,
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

  it('lists every payment on its own, newest first, with its proofs', () => {
    http.expectOne(url).flush({
      savingsGoal: 500,
      payment: { ...paid, id: 'payment-3', amount: 150 },
      payments: [
        { ...paid, id: 'payment-3', amount: 150, proofs: [paid.proofs[0]] },
        { ...paid, id: 'payment-2', amount: 300, checkNumber: null, paidBy: null, proofs: [] },
        { ...paid, id: 'payment-1', amount: 200, stage: 'month-2' },
      ],
      setup: { ...DEFAULT_PROGRAM_SETUP, midPayouts: [{ month: 2, amount: 200, proof: true }] },
    });
    const view = store.view();
    expect(view?.status).toBe('paid');
    expect(view?.showGoal).toBe(false);
    expect(view?.payments).toEqual([
      {
        id: 'payment-3',
        label: 'At graduation',
        amountLabel: '$150.00',
        paidOnLabel: 'Nov 12, 2026',
        checkLabel: 'Check #1048',
        paidBy: 'Frontline Housing',
        proofIds: ['proof-1'],
      },
      {
        id: 'payment-2',
        label: 'At graduation',
        amountLabel: '$300.00',
        paidOnLabel: 'Nov 12, 2026',
        checkLabel: '',
        paidBy: '',
        proofIds: [],
      },
      expect.objectContaining({ id: 'payment-1', label: 'After month 2', amountLabel: '$200.00' }),
    ]);
  });

  it('keeps the goal in view until the final payout is paid', () => {
    http.expectOne(url).flush({
      savingsGoal: 1000,
      payment: null,
      payments: [{ ...paid, id: 'payment-1', amount: 200, stage: 'month-2' }],
      setup: { ...DEFAULT_PROGRAM_SETUP, midPayouts: [{ month: 2, amount: 200, proof: true }] },
    });
    expect(store.view()).toEqual(expect.objectContaining({ status: 'saving', showGoal: true }));
    expect(store.view()?.payments).toHaveLength(1);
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
        payments: [],
      }),
    );
  });

  it('stays hidden when the program has no goal and no payment', () => {
    http.expectOne(url).flush({ savingsGoal: null, payment: null });
    expect(store.view()).toBeNull();
  });

  it('loads the proofs of every payment', () => {
    http.expectOne(url).flush({
      savingsGoal: 1000,
      payment: paid,
      payments: [
        paid,
        { ...paid, id: 'payment-2', proofs: [{ id: 'proof-3', name: 'second.png', type: 'image/png' }] },
      ],
    });
    store.loadProofs();
    http.expectOne(`${url}/proofs/proof-1`).flush(new Blob(['x'], { type: 'image/jpeg' }));
    http.expectOne(`${url}/proofs/proof-2`).flush(new Blob(['y'], { type: 'application/pdf' }));
    http.expectOne(`${url}/proofs/proof-3`).flush(new Blob(['z'], { type: 'image/png' }));
    expect(store.proofs().map(({ id, isImage }) => [id, isImage])).toEqual([
      ['proof-1', true],
      ['proof-2', false],
      ['proof-3', true],
    ]);
  });
});
