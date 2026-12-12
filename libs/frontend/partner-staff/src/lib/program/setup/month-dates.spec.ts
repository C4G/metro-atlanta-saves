import { monthDateRows, monthDatesSummary } from './month-dates-editor.component';

describe('month dates editor helpers', () => {
  const dates = [
    { start: '2027-03-01', end: '2027-03-31' },
    { start: '2027-04-15', end: '2027-05-14' },
  ];

  it('labels each month’s length and the break before it', () => {
    const rows = monthDateRows(dates, 'en-US');
    expect(rows[0]).toEqual(expect.objectContaining({ n: 1, lengthLabel: '31 days', breakLabel: '' }));
    expect(rows[1]).toEqual(expect.objectContaining({ n: 2, lengthLabel: '30 days', breakLabel: 'Break of 14 days' }));
  });

  it('summarizes automatic and custom dates', () => {
    expect(monthDatesSummary([], false)).toBe('Add a start date to see each month’s dates.');
    expect(monthDatesSummary(dates, false)).toContain('Automatic');
    expect(monthDatesSummary(dates, true)).toBe('Custom dates, with 1 break.');
  });
});
