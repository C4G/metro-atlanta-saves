export type MonthDates = { start: string; end: string };

const DAY = 24 * 60 * 60 * 1000;

export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const fromIso = (iso: string) => {
  const [year, month, day] = iso.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
};

const toIso = (time: number) => new Date(time).toISOString().slice(0, 10);

export const addDays = (iso: string, days: number) => toIso(fromIso(iso) + days * DAY);

export const daysBetween = (from: string, to: string) => Math.round((fromIso(to) - fromIso(from)) / DAY);

export const sameDayLater = (iso: string, months: number) => {
  const [year, month, day] = iso.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return toIso(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(day, lastDay)));
};

const isMonthDates = (value: unknown): value is MonthDates =>
  typeof value === 'object' &&
  value !== null &&
  'start' in value &&
  'end' in value &&
  typeof value.start === 'string' &&
  typeof value.end === 'string' &&
  ISO_DATE_PATTERN.test(value.start) &&
  ISO_DATE_PATTERN.test(value.end);

export const savedMonthDates = (value: unknown): MonthDates[] =>
  Array.isArray(value) ? value.filter(isMonthDates).map(({ start, end }) => ({ start, end })) : [];

export const automaticMonthDates = (startIso: string, months: number, from = 0): MonthDates[] =>
  Array.from({ length: Math.max(months, 0) }, (_, index) => ({
    start: sameDayLater(startIso, from + index),
    end: addDays(sameDayLater(startIso, from + index + 1), -1),
  }));

export const monthDatesFor = (startIso: string | null, months: number, custom?: unknown): MonthDates[] => {
  const saved = savedMonthDates(custom).slice(0, months);
  if (!saved.length) return startIso ? automaticMonthDates(startIso, months) : [];
  return [...saved, ...automaticMonthDates(addDays(saved[saved.length - 1].end, 1), months - saved.length)];
};

export const shiftMonthDates = (dates: MonthDates[], days: number): MonthDates[] =>
  dates.map(({ start, end }) => ({ start: addDays(start, days), end: addDays(end, days) }));

export const monthDatesProblem = (dates: MonthDates[]): string | null => {
  for (const [index, { start, end }] of dates.entries()) {
    const label = `Month ${index + 1}`;
    if (!ISO_DATE_PATTERN.test(start) || !ISO_DATE_PATTERN.test(end)) return `Add a start and end date for ${label}.`;
    if (end < start) return `${label} must end on or after the day it starts.`;
    if (index && start <= dates[index - 1].end) return `${label} must start after Month ${index} ends.`;
  }
  return null;
};

export const monthForDate = (dates: MonthDates[], iso: string) => dates.filter(({ start }) => start <= iso).length;

export const clampToMonth = (iso: string, { start, end }: MonthDates) => (iso < start ? start : iso > end ? end : iso);
