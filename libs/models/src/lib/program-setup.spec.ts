import { DEFAULT_PROGRAM_SETUP, paymentLabel, stageLabel } from './program-setup';

describe('stageLabel', () => {
  it('names payouts from the setup', () => {
    const setup = { ...DEFAULT_PROGRAM_SETUP, midPayouts: [{ month: 3, amount: 200, proof: true }] };
    expect(stageLabel(setup, 'month-3')).toBe('After month 3');
    expect(stageLabel(setup, 'final')).toBe('At graduation');
  });

  it('keeps the name of a payout the setup no longer has', () => {
    const setup = { ...DEFAULT_PROGRAM_SETUP, creditScore: false, creditBonus: null };
    expect(stageLabel(setup, 'credit-bonus')).toBe('Credit bonus');
    expect(stageLabel(setup, 'month-2')).toBe('After month 2');
    expect(stageLabel(setup, 'something-else')).toBe('Payout');
  });

  it('uses the name staff gave a payment, or the payout name', () => {
    expect(paymentLabel(DEFAULT_PROGRAM_SETUP, { name: ' First check ', stage: 'final' })).toBe('First check');
    expect(paymentLabel(DEFAULT_PROGRAM_SETUP, { name: '  ', stage: 'final' })).toBe('At graduation');
    expect(paymentLabel(DEFAULT_PROGRAM_SETUP, { stage: null })).toBe('At graduation');
  });
});
