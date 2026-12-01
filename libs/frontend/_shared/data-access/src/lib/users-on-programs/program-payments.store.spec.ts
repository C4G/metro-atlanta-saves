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
  proofName: 'check.jpg',
  proofType: 'image/jpeg',
  notifiedAt: null,
  proofViewedAt: null,
  stage: 'final',
  recordedBy: { id: 'staff-1', firstName: 'Dana', lastName: 'Brooks' },
  ...overrides,
});

const details = { amount: '$1,200.00', paidAt: '2026-11-13', checkNumber: ' 1049 ', paidBy: '', note: '' };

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
        isImage: true,
      }),
    );
    expect(view?.form).toEqual({ amount: '1000.00', paidAt: '2026-11-12', checkNumber: '1048', paidBy: '', note: '' });
  });

  it('sends the form with its proof and adds the saved payment', () => {
    const onSaved = jest.fn();
    const proof = new File(['check'], 'check.jpg', { type: 'image/jpeg' });
    store.record({ userId: 'person-2', ...details, proof, onSaved });
    const request = http.expectOne(`${base}/participants/person-2/payments`);
    const body = request.request.body as FormData;
    expect(body.get('amount')).toBe('1200.00');
    expect(body.get('checkNumber')).toBe('1049');
    expect(body.get('paidAt')).toBe(paymentDate('2026-11-13'));
    expect(body.has('note')).toBe(false);
    expect(body.get('proof')).toBe(proof);
    const saved = payment({ id: 'payment-2', userId: 'person-2' });
    request.flush(saved);
    expect(onSaved).toHaveBeenCalledWith(saved);
    expect(store.byParticipant().get('person-2')).toEqual(saved);
    expect(store.saving()).toBe(false);
  });

  it('shows the server’s reason when a payment is refused', () => {
    store.record({ userId: 'person-1', ...details, proof: new File(['x'], 'x.jpg'), onSaved: jest.fn() });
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

  it('loads the proof as a file the window can show, and swaps it when replaced', () => {
    store.loadProof('payment-1');
    http.expectOne(`${base}/payments/payment-1/proof`).flush(new Blob(['x'], { type: 'image/jpeg' }));
    expect(store.proof()).toEqual({ paymentId: 'payment-1', url: 'blob:proof', name: 'check.jpg', isImage: true });

    store.replaceProof({ paymentId: 'payment-1', proof: new File(['pdf'], 'check.pdf', { type: 'application/pdf' }) });
    const request = http.expectOne(`${base}/payments/payment-1/proof`);
    expect(request.request.method).toBe('PUT');
    request.flush(payment({ proofName: 'check.pdf', proofType: 'application/pdf' }));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:proof');
    expect(store.proof()).toEqual(expect.objectContaining({ name: 'check.pdf', isImage: false }));
  });
});
