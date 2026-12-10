import {
  addDays,
  daysBetween,
  DEFAULT_SESSION_TIME_ZONE,
  MonthDates,
  monthDatesFor,
  zonedDateInput,
  zonedTimeToUtc,
} from '@mas/models';

const monthNumber = (name: string) => Number(/^month\s+(\d+)$/i.exec(name.trim())?.[1] ?? 0);

export const programMonths = (checkpointNames: { name: string }[]) =>
  Math.max(0, ...checkpointNames.map(({ name }) => monthNumber(name)));

export const startIsoOf = (startDate: Date | null | undefined) =>
  startDate ? zonedDateInput(startDate, DEFAULT_SESSION_TIME_ZONE) : null;

export const programMonthDates = (
  program: { startDate: Date | null; monthDates?: unknown },
  months: number,
): MonthDates[] => monthDatesFor(startIsoOf(program.startDate), months, program.monthDates);

const monthOf = (dates: MonthDates[], month: number) => dates[Math.min(Math.max(month, 1), dates.length) - 1];

export const dayInMonth = (dates: MonthDates[], month: number, day: number) =>
  addDays(monthOf(dates, month).start, day - 1);

export const dayOfMonthFor = (dates: MonthDates[], month: number, isoDate: string) =>
  Math.min(31, Math.max(1, daysBetween(monthOf(dates, month).start, isoDate) + 1));

export const dueDateFor = (dates: MonthDates[], month: number, day: number) =>
  zonedTimeToUtc(dayInMonth(dates, month, day), '23:59', DEFAULT_SESSION_TIME_ZONE);

export const programStartDate = (dates: MonthDates[]) =>
  dates.length ? zonedTimeToUtc(dates[0].start, '00:00', DEFAULT_SESSION_TIME_ZONE) : null;

export const programEndDate = (dates: MonthDates[]) => {
  const last = dates[dates.length - 1];
  return last ? new Date(`${last.end}T12:00:00.000Z`) : null;
};
