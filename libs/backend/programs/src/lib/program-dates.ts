import { DEFAULT_SESSION_TIME_ZONE, zonedDateInput, zonedTimeToUtc } from '@mas/models';

const DAY = 24 * 60 * 60 * 1000;

const monthNumber = (name: string) => Number(/^month\s+(\d+)$/i.exec(name.trim())?.[1] ?? 0);

export const programMonths = (checkpointNames: { name: string }[]) =>
  Math.max(0, ...checkpointNames.map(({ name }) => monthNumber(name)));

const fromIso = (iso: string) => {
  const [year, month, day] = iso.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
};

const toIso = (time: number) => new Date(time).toISOString().slice(0, 10);

export const monthStart = (startIso: string, month: number) => {
  const [year, monthIndex, day] = startIso.split('-').map(Number);
  const target = new Date(Date.UTC(year, monthIndex - 1 + month - 1, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return toIso(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(day, lastDay)));
};

export const dayInMonth = (startIso: string, month: number, day: number) =>
  toIso(fromIso(monthStart(startIso, month)) + (day - 1) * DAY);

export const dayOfMonthFor = (startIso: string, month: number, isoDate: string) =>
  Math.min(31, Math.max(1, Math.round((fromIso(isoDate) - fromIso(monthStart(startIso, month))) / DAY) + 1));

export const dueDateFor = (startIso: string, month: number, day: number) =>
  zonedTimeToUtc(dayInMonth(startIso, month, day), '23:59', DEFAULT_SESSION_TIME_ZONE);

export const programEndDate = (startDate: Date, months: number) => {
  const startIso = zonedDateInput(startDate, DEFAULT_SESSION_TIME_ZONE);
  return new Date(fromIso(monthStart(startIso, months + 1)) - DAY + 12 * 60 * 60 * 1000);
};
