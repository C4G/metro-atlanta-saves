import { savingsReviewState } from './savings-review';

describe('savingsReviewState', () => {
  const doc = (createdAt: string) => ({ createdAt });

  it('counts a month as confirmed once staff enter an amount, even zero', () => {
    expect(savingsReviewState({ savedMoney: 0 }, [doc('2027-03-02')])).toBe('confirmed');
    expect(savingsReviewState({ savedMoney: 180 }, [])).toBe('confirmed');
  });

  it('waits for review when a statement is uploaded without an amount', () => {
    expect(savingsReviewState({ savedMoney: null }, [doc('2027-03-02')])).toBe('waiting');
    expect(savingsReviewState(null, [])).toBe('none');
  });

  it('stays not accepted until a newer statement arrives', () => {
    const rejected = { savedMoney: null, savingsRejectedAt: '2027-03-05T12:00:00Z' };
    expect(savingsReviewState(rejected, [doc('2027-03-02T12:00:00Z')])).toBe('rejected');
    expect(savingsReviewState(rejected, [doc('2027-03-02T12:00:00Z'), doc('2027-03-06T09:00:00Z')])).toBe('waiting');
  });
});
