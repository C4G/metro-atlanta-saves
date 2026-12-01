import { monthForDate, savedMonthDates } from '@mas/models';

export const monthNumber = (name: string) => Number(/^month\s+(\d+)$/i.exec(name.trim())?.[1] ?? 0);

const localIsoDate = (date: Date) => {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const monthOfProgram = (startDate: Date | string | null | undefined, today: Date, monthDates?: unknown) => {
  const saved = savedMonthDates(monthDates);
  if (saved.length) return monthForDate(saved, localIsoDate(today));
  if (!startDate) return 1;
  const start = new Date(startDate);
  const elapsed = (today.getFullYear() - start.getFullYear()) * 12 + today.getMonth() - start.getMonth();
  return elapsed + (today.getDate() >= start.getDate() ? 1 : 0);
};
