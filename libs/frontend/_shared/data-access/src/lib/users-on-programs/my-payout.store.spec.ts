import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MyPayout } from '@mas/models';
import { MonthlyProgressStore } from './monthly-progress.store';
import { myPayoutStatus, MyPayoutStore } from './my-payout.store';

const paid: MyPayout['payment'] = {
  id: 'payment-1',
  amount: 1000,
  paidAt: new Date(2026, 10, 12, 12),
  checkNumber: '1048',
  paidBy: 'Frontline Housing',
  proofName: 'check.jpg',
  proofType: 'image/jpeg',
};

describe('myPayoutStatus', () => {
  it('follows the goal until the payment is recorded', () => {
    expect(myPayoutStatus({ savingsGoal: 1000, payment: null }, 820)).toBe('saving');
    expect(myPayoutStatus({ savingsGoal: 1000, payment: null }, 1000)).toBe('ready');
    expect(myPayoutStatus({ savingsGoal: null, payment: paid }, 0)).toBe('paid');
    expect(myPayoutStatus({ savingsGoal: null, payment: null }, 5000)).toBeNull();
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

  it('describes the payment and loads the check photo', () => {
    http.expectOne(url).flush({ savingsGoal: 1000, payment: paid });
    expect(store.view()?.payment).toEqual({
      amountLabel: '$1,000.00',
      paidOnLabel: 'Nov 12, 2026',
      checkLabel: '#1048',
      paidBy: 'Frontline Housing',
      proofName: 'check.jpg',
    });
    store.loadProof();
    http.expectOne(`${url}/proof`).flush(new Blob(['x'], { type: 'image/jpeg' }));
    expect(store.proof()).toEqual({ url: 'blob:check', isImage: true });
  });
});
