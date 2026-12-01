import { durationLabel, timeLabel, timeOptions } from './time-select.component';

describe('time select', () => {
  it('labels times in 12-hour form without a leading zero', () => {
    expect(timeLabel('06:00')).toBe('6:00 AM');
    expect(timeLabel('18:30')).toBe('6:30 PM');
    expect(timeLabel('00:15')).toBe('12:15 AM');
    expect(timeLabel('12:00')).toBe('12:00 PM');
  });

  it('offers 15-minute steps and keeps an off-step saved time', () => {
    const options = timeOptions('18:10', null);
    expect(options).toHaveLength(97);
    expect(options.find(({ value }) => value === '18:10')?.label).toBe('6:10 PM');
  });

  it('shows how long the session runs on end times', () => {
    const options = timeOptions('19:30', '18:00');
    expect(options.find(({ value }) => value === '19:30')?.label).toBe('7:30 PM (1 hr 30 min)');
    expect(options.find(({ value }) => value === '17:00')?.label).toBe('5:00 PM');
    expect(durationLabel(45)).toBe('45 min');
    expect(durationLabel(120)).toBe('2 hr');
  });
});
