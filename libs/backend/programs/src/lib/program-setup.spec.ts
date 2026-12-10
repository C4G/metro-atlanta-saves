jest.mock('@mas/backend-shared', () => ({ imageAbsPath: (path: string) => `/uploads/${path}` }));

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DEFAULT_PROGRAM_SETUP, monthDatesFor, monthDatesProblem, monthForDate, ProgramSetup } from '@mas/models';
import { ProgramSetupDto, SaveTemplateDto } from './dto/program-setup.dto';
import { dayInMonth, dayOfMonthFor, dueDateFor, programEndDate, programMonths } from './program-dates';
import { ProgramTemplatesService } from './program-templates.service';
import { ProgramsService } from './programs.service';

const setup = (overrides: Partial<ProgramSetup> = {}): ProgramSetup => ({ ...DEFAULT_PROGRAM_SETUP, ...overrides });

describe('program dates', () => {
  it('finds each automatic program month and day from the start date', () => {
    expect(monthDatesFor('2027-01-31', 2)[1]).toEqual({ start: '2027-02-28', end: '2027-03-30' });
    expect(monthDatesFor('2027-03-01', 6)[5]).toEqual({ start: '2027-08-01', end: '2027-08-31' });
    expect(dayInMonth(monthDatesFor('2027-03-01', 2), 2, 10)).toBe('2027-04-10');
    expect(dayOfMonthFor(monthDatesFor('2027-03-01', 2), 2, '2027-04-10')).toBe(10);
    expect(programMonths([{ name: 'Month 1' }, { name: 'Month 6' }, { name: 'Lunch Receipt' }])).toBe(6);
  });

  it('dues tasks at the end of the day in Atlanta and ends the program on the last month’s last day', () => {
    const dates = monthDatesFor('2027-03-01', 6);
    expect(dueDateFor(dates, 1, 10).toISOString()).toBe('2027-03-11T04:59:00.000Z');
    expect(dueDateFor(dates, 2, 10).toISOString()).toBe('2027-04-11T03:59:00.000Z');
    expect(programEndDate(dates)?.toISOString().slice(0, 10)).toBe('2027-08-31');
  });

  it('uses saved month dates and continues automatically after them', () => {
    const saved = [
      { start: '2027-03-01', end: '2027-03-31' },
      { start: '2027-04-15', end: '2027-05-14' },
    ];
    const dates = monthDatesFor('2027-03-01', 3, saved);
    expect(dates[2]).toEqual({ start: '2027-05-15', end: '2027-06-14' });
    expect(dayInMonth(dates, 2, 1)).toBe('2027-04-15');
    expect(monthForDate(dates, '2027-04-05')).toBe(1);
    expect(monthForDate(dates, '2027-04-15')).toBe(2);
  });

  it('explains month dates that overlap or run backwards', () => {
    expect(monthDatesProblem([{ start: '2027-03-10', end: '2027-03-01' }])).toBe(
      'Month 1 must end on or after the day it starts.',
    );
    expect(
      monthDatesProblem([
        { start: '2027-03-01', end: '2027-03-31' },
        { start: '2027-03-31', end: '2027-04-30' },
      ]),
    ).toBe('Month 2 must start after Month 1 ends.');
  });
});

describe('ProgramSetupDto', () => {
  it.each([
    [{}, 0],
    [{ savingsRule: 'weekly' }, 1],
    [{ creditBonus: { amount: 0, points: 30 } }, 1],
    [{ midPayouts: [{ month: 2, amount: 200, proof: true }] }, 0],
    [{ midPayouts: [{ month: 2, amount: -5, proof: true }] }, 1],
  ])('validates %o', async (overrides, errors) => {
    expect(await validate(plainToInstance(ProgramSetupDto, setup(overrides as Partial<ProgramSetup>)))).toHaveLength(
      errors,
    );
  });

  it('checks the tasks and sessions inside a template', async () => {
    const template = plainToInstance(SaveTemplateDto, {
      name: 'FAC',
      months: 6,
      setup: setup(),
      workshops: ['Orientation'],
      tasks: [{ month: 1, name: 'Open an account', dueDay: 40, reminderDaysBefore: null, requiresReview: true }],
      sessions: [
        {
          month: 1,
          name: 'Orientation',
          day: 3,
          startTime: '18:00',
          endTime: '19:30',
          timeZone: 'America/New_York',
          place: null,
          link: 'http://zoom.us/j/1',
          reminderDaysBefore: null,
        },
      ],
    });
    const errors = await validate(template);
    expect(errors.map(({ property }) => property).sort()).toEqual(['sessions', 'tasks']);
  });
});

describe('ProgramsService setup', () => {
  const prisma = {
    programTemplate: { findUnique: jest.fn() },
    program: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    requirement: { createMany: jest.fn() },
    programSession: { createMany: jest.fn() },
  };
  let service: ProgramsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ProgramsService(prisma as never);
    jest.spyOn(service, 'saveMonthlyPlan').mockResolvedValue({} as never);
    prisma.program.create.mockResolvedValue({ id: 'program-1' });
    prisma.program.findUnique.mockResolvedValue({ id: 'program-1', checkpointNames: [{ name: 'Month 1' }] });
  });

  it('starts a program from a template with real dates for its tasks and sessions', async () => {
    prisma.programTemplate.findUnique.mockResolvedValue({
      id: 'template-1',
      months: 5,
      setup: setup({ savingsRule: 'monthly', savingsAmount: 100, creditScore: false, creditBonus: null }),
      workshops: ['Orientation', 'Investing 101'],
      tasks: [
        {
          month: 2,
          name: 'Open a brokerage account',
          dueDay: 10,
          reminderDaysBefore: 1,
          requiresReview: false,
          educationalContentId: null,
        },
      ],
      sessions: [
        {
          month: 1,
          name: 'Orientation',
          day: 3,
          startTime: '18:00',
          endTime: '19:30',
          timeZone: 'America/New_York',
          place: 'Library',
          link: null,
          reminderDaysBefore: null,
        },
      ],
    });

    await service.create('partner-1', {
      name: 'WBU Cohort 4',
      partnerId: 'partner-1',
      startDate: '2027-03-01T05:00:00.000Z',
      templateId: 'template-1',
    });

    const data = prisma.program.create.mock.calls[0][0].data;
    expect(data).toEqual(
      expect.objectContaining({
        partnerId: 'partner-1',
        workshops: ['Orientation', 'Investing 101'],
        savingsGoal: 500,
        templateId: 'template-1',
        setup: expect.objectContaining({ creditScore: false }),
      }),
    );
    expect(data.endDate.toISOString().slice(0, 10)).toBe('2027-07-31');
    expect(service.saveMonthlyPlan).toHaveBeenCalledWith('program-1', { months: 5, assignments: [] });
    expect(prisma.requirement.createMany.mock.calls[0][0].data).toEqual([
      expect.objectContaining({
        name: 'Open a brokerage account',
        month: 2,
        dueAt: new Date('2027-04-11T03:59:00.000Z'),
        reminderDaysBefore: 1,
        requiresReview: false,
      }),
    ]);
    expect(prisma.programSession.createMany.mock.calls[0][0].data).toEqual([
      expect.objectContaining({
        name: 'Orientation',
        startsAt: new Date('2027-03-03T23:00:00.000Z'),
        endsAt: new Date('2027-03-04T00:30:00.000Z'),
      }),
    ]);
  });

  it('starts blank with credit score on and a goal for the whole length', async () => {
    await service.create('partner-1', { name: 'Blank', partnerId: 'partner-1', months: 4 });
    expect(prisma.program.create.mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        savingsGoal: 400,
        setup: expect.objectContaining({ creditScore: true }),
        endDate: null,
      }),
    );
    expect(prisma.requirement.createMany).not.toHaveBeenCalled();
  });

  it('keeps custom month dates chosen on the Setup page', async () => {
    const monthDates = [
      { start: '2027-03-01', end: '2027-04-15' },
      { start: '2027-05-01', end: '2027-05-31' },
    ];
    await service.create('partner-1', { name: 'Dated', partnerId: 'partner-1', months: 3, monthDates });
    const data = prisma.program.create.mock.calls[0][0].data;
    expect(data.monthDates).toEqual([...monthDates, { start: '2027-06-01', end: '2027-06-30' }]);
    expect(data.endDate.toISOString().slice(0, 10)).toBe('2027-06-30');
    expect(data.startDate).not.toBeNull();
  });

  it('refuses month dates that overlap', async () => {
    await expect(
      service.create('partner-1', {
        name: 'Overlap',
        partnerId: 'partner-1',
        months: 2,
        monthDates: [
          { start: '2027-03-01', end: '2027-04-15' },
          { start: '2027-04-10', end: '2027-05-10' },
        ],
      }),
    ).rejects.toThrow();
    expect(prisma.program.create).not.toHaveBeenCalled();
  });

  it('works out the savings goal again when the setup changes', async () => {
    prisma.program.findUnique.mockResolvedValue({
      id: 'program-1',
      checkpointNames: [{ name: 'Month 1' }, { name: 'Month 6' }],
    });
    await service.updateSetup('program-1', setup({ savingsRule: 'total', savingsAmount: 1500 }) as never);
    expect(prisma.program.update.mock.calls[0][0].data.savingsGoal).toBe(1500);
  });
});

describe('ProgramTemplatesService', () => {
  const prisma = {
    programTemplate: { create: jest.fn() },
    program: { findUnique: jest.fn() },
  };
  const row = (data: Record<string, unknown>) => ({
    id: 'template-1',
    updatedAt: new Date('2026-11-18T12:00:00Z'),
    updatedBy: { firstName: 'Dana', lastName: 'Brooks' },
    _count: { programs: 0 },
    ...data,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.programTemplate.create.mockImplementation(({ data }) => Promise.resolve(row(data)));
  });

  it('saves a running program as a template, turning dates into days of the month', async () => {
    prisma.program.findUnique.mockResolvedValue({
      setup: setup({ creditScore: true }),
      workshops: ['Orientation'],
      startDate: new Date('2027-03-01T05:00:00.000Z'),
      checkpointNames: [{ name: 'Month 1' }, { name: 'Month 2' }],
      Requirement: [
        {
          name: 'Upload statement',
          month: 2,
          dueAt: new Date('2027-04-11T03:59:00.000Z'),
          reminderDaysBefore: 7,
          requiresReview: true,
          educationalContentId: null,
        },
      ],
      sessions: [
        {
          name: 'Check-in',
          month: 1,
          startsAt: new Date('2027-03-03T23:00:00.000Z'),
          endsAt: new Date('2027-03-04T00:30:00.000Z'),
          timeZone: 'America/New_York',
          place: null,
          link: 'https://zoom.us/j/1',
          reminderDaysBefore: null,
        },
      ],
    });

    const template = await new ProgramTemplatesService(prisma as never).fromProgram(
      'program-1',
      { name: ' FAC 2027 ', description: '' },
      'admin-1',
    );

    expect(template).toEqual(
      expect.objectContaining({
        name: 'FAC 2027',
        description: null,
        months: 2,
        workshops: ['Orientation'],
        tasks: [expect.objectContaining({ month: 2, dueDay: 10, reminderDaysBefore: 7 })],
        sessions: [expect.objectContaining({ day: 3, startTime: '18:00', endTime: '19:30' })],
        updatedBy: 'Dana Brooks',
      }),
    );
    expect(prisma.programTemplate.create.mock.calls[0][0].data.updatedById).toBe('admin-1');
  });

  it('keeps a template start date and custom month dates', async () => {
    const service = new ProgramTemplatesService(prisma as never);
    const template = await service.create(
      {
        name: 'Spring cohort',
        months: 2,
        setup: setup(),
        workshops: [],
        tasks: [],
        sessions: [],
        startDate: '2027-03-01',
        monthDates: [{ start: '2027-03-01', end: '2027-04-15' }],
      } as never,
      'admin-1',
    );
    expect(template.startDate).toBe('2027-03-01');
    expect(template.monthDates).toEqual([
      { start: '2027-03-01', end: '2027-04-15' },
      { start: '2027-04-16', end: '2027-05-15' },
    ]);

    const undated = await service.create(
      { name: 'Undated', months: 2, setup: setup(), workshops: [], tasks: [], sessions: [] } as never,
      'admin-1',
    );
    expect(undated.startDate).toBeNull();
    expect(undated.monthDates).toBeNull();
  });
});
