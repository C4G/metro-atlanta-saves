export const SESSION_TIME_ZONES = [
  { value: 'America/New_York', label: 'Eastern' },
  { value: 'America/Chicago', label: 'Central' },
  { value: 'America/Denver', label: 'Mountain' },
  { value: 'America/Phoenix', label: 'Arizona' },
  { value: 'America/Los_Angeles', label: 'Pacific' },
  { value: 'America/Anchorage', label: 'Alaska' },
  { value: 'Pacific/Honolulu', label: 'Hawaii' },
] as const;

export const DEFAULT_SESSION_TIME_ZONE = 'America/New_York';

export type ProgramSessionView = {
  id: string;
  programId: string;
  month: number;
  name: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  place: string | null;
  link: string | null;
  reminderDaysBefore: number | null;
};

export type CalendarSession = ProgramSessionView & {
  programName: string;
  isEnrolled: boolean;
};

export type SaveProgramSession = {
  month: number;
  name: string;
  date: string;
  startTime: string;
  endTime: string;
  timeZone: string;
  place: string | null;
  link: string | null;
  reminderDaysBefore: number | null;
};

const zoneParts = (at: Date, timeZone: string) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
    hour: value('hour') % 24,
    minute: value('minute'),
    second: value('second'),
  };
};

const zoneOffset = (at: Date, timeZone: string) => {
  const { year, month, day, hour, minute, second } = zoneParts(at, timeZone);
  return Date.UTC(year, month - 1, day, hour, minute, second) - Math.floor(at.getTime() / 1000) * 1000;
};

export const zonedTimeToUtc = (date: string, time: string, timeZone: string): Date => {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const first = wall - zoneOffset(new Date(wall), timeZone);
  return new Date(wall - zoneOffset(new Date(first), timeZone));
};

export const zonedDateInput = (at: Date | string, timeZone: string) => {
  const { year, month, day } = zoneParts(new Date(at), timeZone);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

export const zonedTimeInput = (at: Date | string, timeZone: string) => {
  const { hour, minute } = zoneParts(new Date(at), timeZone);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
};

export const zoneAbbreviation = (at: Date | string, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'short' })
    .formatToParts(new Date(at))
    .find((part) => part.type === 'timeZoneName')?.value ?? '';

export const sessionTimeLabel = (startsAt: Date | string, endsAt: Date | string, timeZone: string) => {
  const clock = (at: Date | string) =>
    new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(at));
  const start = clock(startsAt);
  const end = clock(endsAt);
  const startPeriod = start.slice(-2);
  const sameHalf = startPeriod === end.slice(-2);
  return `${sameHalf ? start.slice(0, -3) : start}–${end} ${zoneAbbreviation(startsAt, timeZone)}`;
};

export const sessionDateParts = (startsAt: Date | string, timeZone: string) => {
  const at = new Date(startsAt);
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-US', { timeZone, ...options }).format(at);
  return {
    weekday: format({ weekday: 'short' }),
    month: format({ month: 'short' }),
    day: format({ day: 'numeric' }),
    isoDate: zonedDateInput(at, timeZone),
  };
};

const NEXT_SESSION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export const nextSessionWithin = <T extends ProgramSessionView>(sessions: readonly T[], now: Date) =>
  sessions
    .filter((session) => {
      const startsIn = new Date(session.startsAt).getTime() - now.getTime();
      return new Date(session.endsAt) > now && startsIn < NEXT_SESSION_WINDOW_MS;
    })
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
    .at(0) ?? null;
