import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ParticipantPayment } from '@mas/models';
import {
  AMOUNT_PATTERN,
  normalizeAmount,
  paymentDate,
  paymentDateInput,
  paymentsByParticipant,
  ProgramPaymentsStore,
} from './program-payments.store';

const payment = (overrides: Partial<ParticipantPayment>): ParticipantPayment => ({
  id: 'payment-1',
  createdAt: new Date('2026-11-02'),
  userId: 'person-1',
  amount: 1000,
  paidAt: new Date(2026, 10, 12, 12),
  checkNumber: '1048',
  paidBy: null,
  note: null,
  proofs: [{ id: 'proof-1', name: 'check.jpg', type: 'image/jpeg' }],
  notifiedAt: null,
  proofViewedAt: null,
  stage: 'final',
  name: null,
  recordedBy: { id: 'staff-1', firstName: 'Dana', lastName: 'Brooks' },
  ...overrides,
});

const details = {
  name: ' First check ',
  amount: '$1,200.00',
  paidAt: '2026-11-13',
  checkNumber: ' 1049 ',
  paidBy: '',
  note: '',
};

describe('payment helpers', () => {
  it.each([
    ['250', true],
    ['250.5', true],
    ['1,250.00', true],
    ['$500', true],
    ['0', false],
    ['0.00', false],
    ['12.345', false],
    ['-5', false],
    ['ten', false],
  ])('accepts %s as an amount: %s', (value, valid) => {
    expect(AMOUNT_PATTERN.test(normalizeAmount(value))).toBe(valid);
  });

  it('sends the paid date at local noon so it reads as the same day everywhere', () => {
    const sent = new Date(paymentDate('2026-11-02'));
    expect([sent.getFullYear(), sent.getMonth(), sent.getDate(), sent.getHours()]).toEqual([2026, 10, 2, 12]);
    expect(paymentDateInput(sent)).toBe('2026-11-02');
  });

  it('finds each participant’s payment', () => {
    const byParticipant = paymentsByParticipant([payment({}), payment({ id: 'payment-2', userId: 'person-2' })]);
    expect(byParticipant.get('person-2')?.id).toBe('payment-2');
  });
});

describe('ProgramPaymentsStore', () => {
  let store: InstanceType<typeof ProgramPaymentsStore>;
  let http: HttpTestingController;
  const base = '/api/users-on-programs/program/program-1';

  beforeEach(() => {
    URL.createObjectURL = jest.fn(() => 'blob:proof');
    URL.revokeObjectURL = jest.fn();
    TestBed.configureTestingModule({
      providers: [ProgramPaymentsStore, provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(ProgramPaymentsStore);
    http = TestBed.inject(HttpTestingController);
    store.load('program-1');
    http.expectOne(`${base}/payments`).flush([payment({})]);
  });
  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('describes a payment for the payment window', () => {
    const view = store.views().get('payment-1');
    expect(view).toEqual(
      expect.objectContaining({
        amountLabel: '$1,000.00',
        paidOnLabel: 'Nov 12, 2026',
        recordedByLabel: 'Recorded by Dana Brooks',
        notifiedLabel: 'Email not sent',
        viewedLabel: 'Participant hasn’t opened the proof yet',
        proofCountLabel: '1 proof',
      }),
    );
    expect(view?.form).toEqual({
      name: '',
      amount: '1000.00',
      paidAt: '2026-11-12',
      checkNumber: '1048',
      paidBy: '',
      note: '',
    });
  });

  it('sends the form with its proof and adds the saved payment', () => {
    const onSaved = jest.fn();
    const proof = new File(['check'], 'check.jpg', { type: 'image/jpeg' });
    const receipt = new File(['receipt'], 'receipt.pdf', { type: 'application/pdf' });
    store.record({ userId: 'person-2', ...details, proofs: [proof, receipt], onSaved });
    const request = http.expectOne(`${base}/participants/person-2/payments`);
    const body = request.request.body as FormData;
    expect(body.get('amount')).toBe('1200.00');
    expect(body.get('checkNumber')).toBe('1049');
    expect(body.get('name')).toBe('First check');
    expect(body.get('paidAt')).toBe(paymentDate('2026-11-13'));
    expect(body.has('note')).toBe(false);
    expect(body.getAll('proof')).toEqual([proof, receipt]);
    const saved = payment({ id: 'payment-2', userId: 'person-2' });
    request.flush(saved);
    expect(onSaved).toHaveBeenCalledWith(saved);
    expect(store.byParticipant().get('person-2')).toEqual(saved);
    expect(store.saving()).toBe(false);
  });

  it('shows the server’s reason when a payment is refused', () => {
    store.record({ userId: 'person-1', ...details, proofs: [new File(['x'], 'x.jpg')], onSaved: jest.fn() });
    http
      .expectOne(`${base}/participants/person-1/payments`)
      .flush({ message: ['This participant has already been paid.'] }, { status: 409, statusText: 'Conflict' });
    expect(store.error()).toBe('This participant has already been paid.');
  });

  it('saves edited details in place', () => {
    const onSaved = jest.fn();
    store.update({ paymentId: 'payment-1', details, onSaved });
    const request = http.expectOne(`${base}/payments/payment-1`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({
      name: 'First check',
      amount: '1200.00',
      paidAt: paymentDate('2026-11-13'),
      checkNumber: '1049',
      paidBy: '',
      note: '',
    });
    request.flush(payment({ amount: 1200 }));
    expect(store.payments()).toHaveLength(1);
    expect(store.payments()[0].amount).toBe(1200);
    expect(onSaved).toHaveBeenCalled();
  });

  it('loads every proof, adds more and removes one', () => {
    store.loadProofs('payment-1');
    http.expectOne(`${base}/payments/payment-1/proofs/proof-1`).flush(new Blob(['x'], { type: 'image/jpeg' }));
    expect(store.proofs()).toEqual([
      { id: 'proof-1', paymentId: 'payment-1', url: 'blob:proof', name: 'check.jpg', isImage: true },
    ]);

    store.addProofs({
      paymentId: 'payment-1',
      files: [new File(['pdf'], 'receipt.pdf', { type: 'application/pdf' })],
    });
    const add = http.expectOne(`${base}/payments/payment-1/proofs`);
    expect(add.request.method).toBe('POST');
    add.flush(
      payment({
        proofs: [
          { id: 'proof-1', name: 'check.jpg', type: 'image/jpeg' },
          { id: 'proof-2', name: 'receipt.pdf', type: 'application/pdf' },
        ],
      }),
    );
    http.expectOne(`${base}/payments/payment-1/proofs/proof-1`).flush(new Blob(['x'], { type: 'image/jpeg' }));
    http.expectOne(`${base}/payments/payment-1/proofs/proof-2`).flush(new Blob(['y'], { type: 'application/pdf' }));
    expect(store.proofs().map(({ id, isImage }) => [id, isImage])).toEqual([
      ['proof-1', true],
      ['proof-2', false],
    ]);
    expect(store.views().get('payment-1')?.proofCountLabel).toBe('2 proofs');

    store.removeProof({ paymentId: 'payment-1', proofId: 'proof-2' });
    const remove = http.expectOne(`${base}/payments/payment-1/proofs/proof-2`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(payment({}));
    expect(store.proofs().map(({ id }) => id)).toEqual(['proof-1']);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:proof');
  });
});
