jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: { EVERY_10_MINUTES: '*/10 * * * *' },
}));
jest.mock('@mas/backend-mail', () => ({ MailService: class {} }));

import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { sessionDateParts, sessionTimeLabel, zonedDateInput, zonedTimeInput, zonedTimeToUtc } from '@mas/models';
import { SaveProgramSessionDto } from './dto/save-program-session.dto';
import { ProgramSessionsService, sessionTimes } from './program-sessions.service';

const body = (overrides: Partial<SaveProgramSessionDto> = {}): SaveProgramSessionDto => ({
  month: 4,
  name: ' Month 4 group check-in ',
  date: '2026-11-23',
  startTime: '18:00',
  endTime: '19:30',
  timeZone: 'America/New_York',
  place: ' Westside Library, Room B ',
  link: 'https://zoom.us/j/84213307715',
  reminderDaysBefore: 1,
  ...overrides,
});

describe('session time helpers', () => {
  it('turns a local wall time in a time zone into the right instant, in winter and summer', () => {
    expect(zonedTimeToUtc('2026-11-23', '18:00', 'America/New_York').toISOString()).toBe('2026-11-23T23:00:00.000Z');
    expect(zonedTimeToUtc('2026-06-10', '18:00', 'America/New_York').toISOString()).toBe('2026-06-10T22:00:00.000Z');
    expect(zonedTimeToUtc('2026-11-23', '18:00', 'America/Chicago').toISOString()).toBe('2026-11-24T00:00:00.000Z');
  });

  it('reads an instant back as the date and time staff entered', () => {
    const startsAt = zonedTimeToUtc('2026-11-23', '18:00', 'America/Los_Angeles');
    expect(zonedDateInput(startsAt, 'America/Los_Angeles')).toBe('2026-11-23');
    expect(zonedTimeInput(startsAt, 'America/Los_Angeles')).toBe('18:00');
  });

  it('labels the time with the zone’s short name for that date', () => {
    const start = zonedTimeToUtc('2026-11-23', '18:00', 'America/New_York');
    const end = zonedTimeToUtc('2026-11-23', '19:30', 'America/New_York');
    expect(sessionTimeLabel(start, end, 'America/New_York')).toBe('6:00–7:30 PM EST');
    const summer = zonedTimeToUtc('2026-06-10', '11:00', 'America/New_York');
    const summerEnd = zonedTimeToUtc('2026-06-10', '13:00', 'America/New_York');
    expect(sessionTimeLabel(summer, summerEnd, 'America/New_York')).toBe('11:00 AM–1:00 PM EDT');
    expect(sessionDateParts(start, 'America/New_York')).toEqual({
      weekday: 'Mon',
      month: 'Nov',
      day: '23',
      isoDate: '2026-11-23',
    });
  });

  it('refuses a session that ends before it starts', () => {
    expect(() => sessionTimes(body({ endTime: '17:00' }))).toThrow(BadRequestException);
  });
});

describe('SaveProgramSessionDto', () => {
  it.each([
    [{}, 0],
    [{ link: 'http://zoom.us/j/1' }, 1],
    [{ timeZone: 'Europe/London' }, 1],
    [{ startTime: '25:00' }, 1],
    [{ reminderDaysBefore: 3 }, 1],
    [{ link: null, place: null, reminderDaysBefore: null }, 0],
  ])('validates %o', async (overrides, errors) => {
    expect(await validate(plainToInstance(SaveProgramSessionDto, body(overrides as never)))).toHaveLength(errors);
  });
});

describe('ProgramSessionsService', () => {
  const prisma = {
    programSession: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
    },
    usersOnPrograms: { findUnique: jest.fn(), findMany: jest.fn() },
  };
  const mail = { sendSessionReminder: jest.fn() };
  const row = {
    id: 'session-1',
    programId: 'program-1',
    month: 4,
    name: 'Month 4 group check-in',
    startsAt: new Date('2026-11-23T23:00:00.000Z'),
    endsAt: new Date('2026-11-24T00:30:00.000Z'),
    timeZone: 'America/New_York',
    place: 'Westside Library, Room B',
    link: null,
    reminderDaysBefore: 1,
  };
  let service: ProgramSessionsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ProgramSessionsService(prisma as never, mail as never);
  });

  it('saves a session with trimmed text and real start and end times', async () => {
    prisma.programSession.create.mockResolvedValue(row);
    const saved = await service.create('program-1', body());

    expect(prisma.programSession.create.mock.calls[0][0].data).toEqual({
      programId: 'program-1',
      month: 4,
      name: 'Month 4 group check-in',
      startsAt: new Date('2026-11-23T23:00:00.000Z'),
      endsAt: new Date('2026-11-24T00:30:00.000Z'),
      timeZone: 'America/New_York',
      place: 'Westside Library, Room B',
      link: 'https://zoom.us/j/84213307715',
      reminderDaysBefore: 1,
    });
    expect(saved.startsAt).toBe('2026-11-23T23:00:00.000Z');
  });

  it('clears the sent reminder when a session changes, and refuses sessions from another program', async () => {
    prisma.programSession.findFirst.mockResolvedValueOnce({ id: 'session-1' });
    prisma.programSession.update.mockResolvedValue(row);
    await service.update('program-1', 'session-1', body({ place: '', link: '' }));
    expect(prisma.programSession.update.mock.calls[0][0].data).toEqual(
      expect.objectContaining({ place: null, link: null, reminderSentAt: null }),
    );

    prisma.programSession.findFirst.mockResolvedValueOnce(null);
    await expect(service.remove('program-2', 'session-1')).rejects.toThrow(NotFoundException);
  });

  it('only shows sessions to enrolled participants', async () => {
    prisma.usersOnPrograms.findUnique.mockResolvedValueOnce(null);
    await expect(service.listForParticipant('program-1', 'person-1')).rejects.toThrow(UnauthorizedException);

    prisma.usersOnPrograms.findUnique.mockResolvedValueOnce({ userId: 'person-1' });
    prisma.programSession.findMany.mockResolvedValueOnce([row]);
    expect(await service.listForParticipant('program-1', 'person-1')).toEqual([
      expect.objectContaining({ id: 'session-1', startsAt: '2026-11-23T23:00:00.000Z' }),
    ]);
  });

  it('puts enrolled and managed sessions on the calendar', async () => {
    prisma.usersOnPrograms.findMany.mockResolvedValue([{ programId: 'program-1' }]);
    prisma.programSession.findMany.mockResolvedValue([
      { ...row, program: { name: 'Pilot' } },
      { ...row, id: 'session-2', programId: 'program-2', program: { name: 'Fall cohort' } },
    ]);

    const sessions = await service.calendar({ id: 'staff-1', role: 'Partner_Staff', partnerId: 'partner-1' });

    expect(prisma.programSession.findMany.mock.calls[0][0].where).toEqual({
      OR: [{ programId: { in: ['program-1'] } }, { program: { partnerId: 'partner-1', isTemplate: false } }],
    });
    expect(sessions.map(({ id, programName, isEnrolled }) => [id, programName, isEnrolled])).toEqual([
      ['session-1', 'Pilot', true],
      ['session-2', 'Fall cohort', false],
    ]);
  });

  it('emails active participants once when a reminder is due, and skips reminders that are not due yet', async () => {
    const program = {
      name: 'Pilot',
      UsersOnPrograms: [
        { user: { email: 'maya@example.com', firstName: 'Maya' } },
        { user: { email: 'andre@example.com', firstName: 'Andre' } },
      ],
    };
    prisma.programSession.findMany.mockResolvedValue([
      { ...row, program },
      { ...row, id: 'session-later', reminderDaysBefore: 1, startsAt: new Date('2026-11-27T23:00:00.000Z'), program },
    ]);
    prisma.programSession.updateMany.mockResolvedValue({ count: 1 });
    mail.sendSessionReminder.mockRejectedValueOnce(new Error('SMTP down')).mockResolvedValue(undefined);

    await service.sendDueReminders(new Date('2026-11-23T12:00:00.000Z'));

    expect(prisma.programSession.updateMany).toHaveBeenCalledTimes(1);
    expect(prisma.programSession.updateMany).toHaveBeenCalledWith({
      where: { id: 'session-1', reminderSentAt: null },
      data: { reminderSentAt: new Date('2026-11-23T12:00:00.000Z') },
    });
    expect(prisma.programSession.findMany.mock.calls[0][0].where.program).toEqual({ inactiveAt: null });
    expect(mail.sendSessionReminder).toHaveBeenCalledTimes(2);
    expect(mail.sendSessionReminder).toHaveBeenLastCalledWith(
      expect.objectContaining({ email: 'andre@example.com', programName: 'Pilot' }),
    );
  });
});
