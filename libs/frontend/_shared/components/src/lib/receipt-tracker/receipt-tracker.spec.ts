import { receiptSteps } from './receipt-tracker.component';

describe('receiptSteps', () => {
  const statuses = (state: Parameters<typeof receiptSteps>[0]) =>
    receiptSteps(state).map(({ label, status }) => `${label}:${status}`);

  it('follows a receipt from upload to approval', () => {
    expect(statuses('none')).toEqual(['Uploaded:todo', 'Pending approval:todo', 'Approved:todo']);
    expect(statuses('waiting')).toEqual(['Uploaded:done', 'Pending approval:current', 'Approved:todo']);
    expect(statuses('confirmed')).toEqual(['Uploaded:done', 'Pending approval:done', 'Approved:done']);
  });

  it('marks the middle step when a receipt is not accepted', () => {
    expect(statuses('rejected')).toEqual(['Uploaded:done', 'Not accepted:failed', 'Approved:todo']);
  });
});
