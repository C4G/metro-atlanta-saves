import { programDatesFor, programDatesProblem, withStartDate } from './program-dates-editor.component';

describe('program dates on the Setup page', () => {
  const custom = [
    { start: '2027-03-01', end: '2027-04-15' },
    { start: '2027-05-01', end: '2027-05-31' },
  ];

  it('fills automatic months after the custom ones', () => {
    const dates = programDatesFor({ startDate: '2027-03-01', months: 3, customDates: custom });
    expect(dates).toEqual([...custom, { start: '2027-06-01', end: '2027-06-30' }]);
    expect(programDatesFor({ startDate: '', months: 3, customDates: null })).toEqual([]);
  });

  it('moves custom months with the start date and drops them when the start date is cleared', () => {
    const moved = withStartDate({ startDate: '2027-03-01', months: 2, customDates: custom }, '2027-03-08');
    expect(moved.customDates?.[0]).toEqual({ start: '2027-03-08', end: '2027-04-22' });
    expect(withStartDate(moved, '').customDates).toBeNull();
  });

  it('flags months that overlap', () => {
    const overlapping = [custom[0], { start: '2027-04-10', end: '2027-05-10' }];
    expect(programDatesProblem({ startDate: '2027-03-01', months: 2, customDates: overlapping })).toBe(
      'Month 2 must start after Month 1 ends.',
    );
    expect(programDatesProblem({ startDate: '2027-03-01', months: 2, customDates: null })).toBeNull();
  });
});
